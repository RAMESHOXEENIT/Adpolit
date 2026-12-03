import type { SyncJob } from "@/types/database";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit/logger";
import { MicrosoftAdvertisingClient, type MicrosoftAdsCredentials } from "@/lib/microsoft/ads-client";
import { decrypt, encrypt } from "@/lib/security/credentials";
import { normalizeMicrosoftCampaign, normalizeMicrosoftMetrics } from "@/lib/normalization";
import { recordRecentOrganizationAnomalies } from "@/lib/intelligence/sync-analysis";

type SyncType = SyncJob["type"];

interface MicrosoftConnection {
  id: string;
  provider_account_id: string;
  credentials: unknown;
}

export async function startMicrosoftSync(opts: {
  organizationId: string;
  connectionId: string;
  type: SyncType;
  days?: number;
  actorUserId?: string;
}): Promise<string> {
  const admin = createAdminClient();
  const { data: job, error } = await admin
    .from("sync_jobs")
    .insert({
      organization_id: opts.organizationId,
      connection_id: opts.connectionId,
      type: opts.type,
      status: "pending",
    })
    .select("id")
    .single();
  if (error || !job) throw new Error(`Failed to create Microsoft Ads sync job: ${error?.message}`);

  void runMicrosoftSync(job.id, opts).catch(async (err) => {
    await admin
      .from("sync_jobs")
      .update({ status: "failed", error: String(err), finished_at: new Date().toISOString() })
      .eq("id", job.id);
  });
  return job.id;
}

async function runMicrosoftSync(
  jobId: string,
  opts: { organizationId: string; connectionId: string; type: SyncType; days?: number; actorUserId?: string }
): Promise<void> {
  const admin = createAdminClient();
  await admin.from("sync_jobs").update({ status: "running", started_at: new Date().toISOString() }).eq("id", jobId);

  try {
    const { data, error } = await admin
      .from("ad_connections")
      .select("id, provider_account_id, credentials")
      .eq("id", opts.connectionId)
      .eq("organization_id", opts.organizationId)
      .eq("provider", "microsoft")
      .single();
    if (error || !data) throw new Error("Microsoft Ads connection not found");
    if (data.provider_account_id.startsWith("pending_selection:")) {
      throw new Error("Select a Microsoft Ads account before syncing");
    }

    const connection = data as MicrosoftConnection;
    const client = new MicrosoftAdvertisingClient(parseCredentials(connection.credentials));
    const days = opts.days ?? (opts.type === "initial" || opts.type === "historical" ? 90 : 7);
    if (!Number.isInteger(days) || days < 1 || days > 3650) {
      throw new Error("Microsoft Ads sync days must be between 1 and 3650");
    }
    const endDate = new Date();
    const startDate = new Date(Date.now() - (days - 1) * 86400000);
    const start = startDate.toISOString().slice(0, 10);
    const end = endDate.toISOString().slice(0, 10);
    const rows = await client.getCampaignPerformance(connection.provider_account_id, start, end);

    const campaignRows = [...new Map(rows.map((row) => [row.campaignId, row])).values()].map((row) => {
      const campaign = normalizeMicrosoftCampaign({
        id: row.campaignId,
        name: row.name,
        status: row.status,
        currency: row.currency,
      });
      return {
        organization_id: opts.organizationId,
        connection_id: connection.id,
        provider: "microsoft" as const,
        external_id: campaign.external_id,
        name: campaign.name,
        status: campaign.status,
        objective: campaign.objective,
        budget: campaign.budget,
        currency: campaign.currency,
        start_date: campaign.start_date,
        end_date: campaign.end_date,
        metadata: campaign.metadata,
      };
    });

    const campaignIds = new Map<string, string>();
    if (campaignRows.length > 0) {
      const { data: saved, error: campaignError } = await admin
        .from("campaigns")
        .upsert(campaignRows, { onConflict: "connection_id,external_id" })
        .select("id, external_id");
      if (campaignError || !saved) {
        throw new Error(`Failed to save Microsoft Ads campaigns: ${campaignError?.message ?? "No rows returned"}`);
      }
      for (const campaign of saved) campaignIds.set(campaign.external_id, campaign.id);
    }

    const providerAdGroups = await client.getAdGroups(connection.provider_account_id, [...campaignIds.keys()]);
    const adGroupRows = providerAdGroups.flatMap((group) => {
      const campaignId = campaignIds.get(group.campaignId);
      if (!campaignId) return [];
      return [{
        organization_id: opts.organizationId,
        campaign_id: campaignId,
        provider: "microsoft" as const,
        external_id: group.id,
        name: group.name,
        status: group.status.toLowerCase(),
        metadata: { raw_status: group.status },
      }];
    });
    const savedAdGroups = [];
    for (let index = 0; index < adGroupRows.length; index += 500) {
      const { data, error: adGroupError } = await admin
        .from("ad_groups")
        .upsert(adGroupRows.slice(index, index + 500), { onConflict: "campaign_id,external_id" })
        .select("id, external_id");
      if (adGroupError || !data) {
        throw new Error(`Failed to save Microsoft Ads ad groups: ${adGroupError?.message ?? "No rows returned"}`);
      }
      savedAdGroups.push(...data);
    }
    const adGroupIds = new Map(savedAdGroups.map((group) => [group.external_id, group.id]));
    const providerAds = await client.getAds(connection.provider_account_id, [...adGroupIds.keys()]);
    const adRows = providerAds.flatMap((ad) => {
      const adGroupId = adGroupIds.get(ad.adGroupId);
      if (!adGroupId) return [];
      return [{
        organization_id: opts.organizationId,
        ad_group_id: adGroupId,
        provider: "microsoft" as const,
        external_id: ad.id,
        name: ad.name,
        status: ad.status.toLowerCase(),
        type: ad.type,
        headlines: ad.headlines,
        descriptions: ad.descriptions,
        final_url: ad.finalUrl,
        metadata: {},
      }];
    });
    for (let index = 0; index < adRows.length; index += 500) {
      const { error: adError } = await admin
        .from("ads")
        .upsert(adRows.slice(index, index + 500), { onConflict: "ad_group_id,external_id" });
      if (adError) throw new Error(`Failed to save Microsoft Ads: ${adError.message}`);
    }

    const performanceRows = rows.flatMap((row) => {
      const campaignId = campaignIds.get(row.campaignId);
      if (!campaignId) return [];
      const metrics = normalizeMicrosoftMetrics({
        date: row.date,
        spend: row.spend,
        impressions: row.impressions,
        clicks: row.clicks,
        conversions: row.conversions,
        conversion_value: row.conversionValue,
      });
      return [{
        organization_id: opts.organizationId,
        entity_type: "campaign" as const,
        campaign_id: campaignId,
        provider: "microsoft" as const,
        date: metrics.date,
        spend: metrics.spend,
        impressions: metrics.impressions,
        clicks: metrics.clicks,
        leads: metrics.leads,
        conversions: metrics.conversions,
        conversion_value: metrics.conversion_value,
      }];
    });

    for (let index = 0; index < performanceRows.length; index += 500) {
      const { error: performanceError } = await admin
        .from("performance_data")
        .upsert(performanceRows.slice(index, index + 500), { onConflict: "campaign_id,date" });
      if (performanceError) {
        throw new Error(`Failed to save Microsoft Ads performance data: ${performanceError.message}`);
      }
    }

    const anomalyCount = await recordRecentOrganizationAnomalies(admin, opts.organizationId);
    const now = new Date().toISOString();
    const refreshedCredentials = await client.getCredentialsWithCustomerId();
    const [{ error: jobError }, { error: connectionError }] = await Promise.all([
      admin
        .from("sync_jobs")
        .update({
          status: "completed",
          records_synced: campaignRows.length + adGroupRows.length + adRows.length + performanceRows.length,
          finished_at: now,
        })
        .eq("id", jobId),
      admin
        .from("ad_connections")
        .update({
          credentials: { p: encrypt(JSON.stringify(refreshedCredentials)) },
          last_synced_at: now,
        })
        .eq("id", connection.id)
        .eq("organization_id", opts.organizationId),
    ]);
    if (jobError) throw new Error(`Failed to complete Microsoft Ads sync: ${jobError.message}`);
    if (connectionError) throw new Error(`Failed to update Microsoft Ads connection: ${connectionError.message}`);

    await writeAuditLog({
      organizationId: opts.organizationId,
      actorUserId: opts.actorUserId ?? null,
      action: "ad_sync.completed",
      entityType: "sync_job",
      entityId: jobId,
      metadata: {
        provider: "microsoft",
        records: campaignRows.length + adGroupRows.length + adRows.length + performanceRows.length,
        anomalies: anomalyCount,
        type: opts.type,
      },
    });
  } catch (err) {
    await admin
      .from("sync_jobs")
      .update({ status: "failed", error: String(err), finished_at: new Date().toISOString() })
      .eq("id", jobId);
    throw err;
  }
}

function parseCredentials(value: unknown): MicrosoftAdsCredentials {
  const raw = value as { p?: string } | string | null;
  const envelope = typeof raw === "string" ? raw : raw?.p;
  if (!envelope) throw new Error("Missing encrypted credentials on Microsoft Ads connection");
  return JSON.parse(decrypt(envelope)) as MicrosoftAdsCredentials;
}
