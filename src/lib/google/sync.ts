import type { SyncJob } from "@/types/database";
import { createAdminClient } from "@/lib/supabase/admin";
import { decrypt } from "@/lib/security/credentials";
import { GoogleAdsClient, type GoogleAdsCredentials } from "@/lib/google/ads-client";
import { normalizeGoogleCampaign, normalizeGoogleMetrics } from "@/lib/normalization";
import { writeAuditLog } from "@/lib/audit/logger";
import { diffCampaignState } from "@/lib/intelligence/changes";
import { recordRecentOrganizationAnomalies } from "@/lib/intelligence/sync-analysis";

/**
 * Module 09 — Google Ads Data Sync
 *
 * Sync types: initial | scheduled | manual | historical
 * Statuses:   pending → running → completed | partial | failed
 *
 * The sync pipeline:
 *   fetch → normalize (Module 10) → upsert campaigns/ad groups/ads
 *   → upsert performance_data (Module 11) → detect changes (Module 15)
 */

export type SyncType = SyncJob["type"];

interface ConnectionRow {
  id: string;
  organization_id: string;
  provider_account_id: string;
  credentials: unknown;
}

export async function startSync(opts: {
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

  if (error || !job) throw new Error(`Failed to create sync job: ${error?.message}`);

  // Fire and forget — in production move this to a queue (e.g. Supabase Edge Function / cron).
  void runSync(job.id, opts).catch(async (err) => {
    await admin
      .from("sync_jobs")
      .update({ status: "failed", error: String(err), finished_at: new Date().toISOString() })
      .eq("id", job.id);
  });

  return job.id;
}

async function runSync(
  jobId: string,
  opts: { organizationId: string; connectionId: string; type: SyncType; days?: number; actorUserId?: string }
): Promise<void> {
  const admin = createAdminClient();
  await admin
    .from("sync_jobs")
    .update({ status: "running", started_at: new Date().toISOString() })
    .eq("id", jobId);

  try {
    const { data: connection, error } = await admin
      .from("ad_connections")
      .select("id, organization_id, provider_account_id, credentials")
      .eq("id", opts.connectionId)
      .eq("organization_id", opts.organizationId)
      .single();

    if (error || !connection) throw new Error("Connection not found");
    if (connection.provider_account_id.startsWith("pending_selection:")) {
      throw new Error("Select a Google Ads account before syncing");
    }

    const creds = parseCredentials((connection as unknown as ConnectionRow).credentials);
    const client = new GoogleAdsClient(creds);

    const days = opts.days ?? (opts.type === "initial" || opts.type === "historical" ? 90 : 7);
    const endDate = new Date();
    const startDate = new Date(Date.now() - days * 86400000);

    const rows = await client.getCampaigns(
      connection.provider_account_id,
      startDate.toISOString().slice(0, 10),
      endDate.toISOString().slice(0, 10)
    );

    const campaignRows = [...new Map(rows.map((row) => [row.campaign.id, row])).values()].map((row) => {
      const campaign = normalizeGoogleCampaign(row, row.customer.currency_code || "USD");
      return {
        organization_id: opts.organizationId,
        connection_id: connection.id,
        provider: "google" as const,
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
    let changeCount = 0;
    let adGroupCount = 0;
    let adCount = 0;
    if (campaignRows.length > 0) {
      const externalIds = campaignRows.map((campaign) => campaign.external_id);
      const { data: previousCampaigns, error: previousError } = await admin
        .from("campaigns")
        .select("id, external_id, name, status, budget, objective, start_date, end_date")
        .eq("connection_id", connection.id)
        .eq("organization_id", opts.organizationId)
        .in("external_id", externalIds);
      if (previousError) throw new Error(`Failed to load previous Google campaign data: ${previousError.message}`);
      const previousByExternalId = new Map(
        (previousCampaigns ?? []).map((campaign) => [campaign.external_id, campaign])
      );

      const { data: savedCampaigns, error: campaignError } = await admin
        .from("campaigns")
        .upsert(campaignRows, { onConflict: "connection_id,external_id" })
        .select("id, external_id");
      if (campaignError || !savedCampaigns) {
        throw new Error(`Failed to save Google campaigns: ${campaignError?.message ?? "No rows returned"}`);
      }
      for (const campaign of savedCampaigns) campaignIds.set(campaign.external_id, campaign.id);

      const providerAdGroups = await client.getAdGroups(connection.provider_account_id);
      const adGroupRows = providerAdGroups.flatMap((row) => {
        const campaignId = campaignIds.get(row.campaign.id);
        if (!campaignId) return [];
        return [{
          organization_id: opts.organizationId,
          campaign_id: campaignId,
          provider: "google" as const,
          external_id: row.ad_group.id,
          name: row.ad_group.name,
          status: row.ad_group.status.toLowerCase(),
          metadata: { raw_status: row.ad_group.status },
        }];
      });
      const savedAdGroups = [];
      for (let index = 0; index < adGroupRows.length; index += 500) {
        const { data, error: adGroupError } = await admin
          .from("ad_groups")
          .upsert(adGroupRows.slice(index, index + 500), { onConflict: "campaign_id,external_id" })
          .select("id, external_id");
        if (adGroupError || !data) {
          throw new Error(`Failed to save Google ad groups: ${adGroupError?.message ?? "No rows returned"}`);
        }
        savedAdGroups.push(...data);
      }
      adGroupCount = adGroupRows.length;
      const adGroupIds = new Map(savedAdGroups.map((group) => [group.external_id, group.id]));
      const providerAds = await client.getAds(connection.provider_account_id);
      const adRows = providerAds.flatMap((row) => {
        const adGroupId = adGroupIds.get(row.ad_group.id);
        if (!adGroupId) return [];
        const headlines = row.ad_group_ad.ad.responsive_search_ad?.headlines?.map((asset) => asset.text) ?? [];
        const descriptions = row.ad_group_ad.ad.responsive_search_ad?.descriptions?.map((asset) => asset.text) ?? [];
        return [{
          organization_id: opts.organizationId,
          ad_group_id: adGroupId,
          provider: "google" as const,
          external_id: row.ad_group_ad.ad.id,
          name: headlines[0] || `${row.ad_group_ad.ad.type} ${row.ad_group_ad.ad.id}`,
          status: row.ad_group_ad.status.toLowerCase(),
          type: row.ad_group_ad.ad.type,
          headlines,
          descriptions,
          final_url: row.ad_group_ad.ad.final_urls?.[0] ?? null,
          metadata: {},
        }];
      });
      for (let index = 0; index < adRows.length; index += 500) {
        const { error: adError } = await admin
          .from("ads")
          .upsert(adRows.slice(index, index + 500), { onConflict: "ad_group_id,external_id" });
        if (adError) throw new Error(`Failed to save Google ads: ${adError.message}`);
      }
      adCount = adRows.length;

      const campaignByExternalId = new Map(campaignRows.map((campaign) => [campaign.external_id, campaign]));
      const changes = savedCampaigns.flatMap((saved) => {
        const previous = previousByExternalId.get(saved.external_id);
        const current = campaignByExternalId.get(saved.external_id);
        if (!previous || !current) return [];
        const detected = diffCampaignState(
          {
            budget: previous.budget,
            status: previous.status,
            objective: previous.objective,
            start_date: previous.start_date,
            end_date: previous.end_date,
            name: previous.name,
          },
          {
            budget: current.budget,
            status: current.status,
            objective: current.objective,
            start_date: current.start_date,
            end_date: current.end_date,
            name: current.name,
          }
        );
        return detected.map((change) => ({
          organization_id: opts.organizationId,
          campaign_id: saved.id,
          provider: "google" as const,
          field: change.field,
          old_value: change.old_value,
          new_value: change.new_value,
          change_type: change.change_type,
          detected_at: new Date().toISOString(),
        }));
      });
      if (changes.length > 0) {
        const { error: changeError } = await admin.from("campaign_changes").insert(changes);
        if (changeError) throw new Error(`Failed to save Google campaign changes: ${changeError.message}`);
        changeCount = changes.length;
      }
    }

    const performanceRows = rows.flatMap((row) => {
      const campaignId = campaignIds.get(row.campaign.id);
      if (!campaignId) return [];
      const metrics = normalizeGoogleMetrics(row.metrics, row.segments.date, row.leads);
      return [{
        organization_id: opts.organizationId,
        entity_type: "campaign" as const,
        campaign_id: campaignId,
        provider: "google" as const,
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
        throw new Error(`Failed to save Google performance data: ${performanceError.message}`);
      }
    }

    const anomalyCount = await recordRecentOrganizationAnomalies(admin, opts.organizationId);
    const records = campaignRows.length + adGroupCount + adCount + performanceRows.length + changeCount;
    const { error: jobError } = await admin
      .from("sync_jobs")
      .update({ status: "completed", records_synced: records, finished_at: new Date().toISOString() })
      .eq("id", jobId);
    if (jobError) throw new Error(`Failed to complete Google sync job: ${jobError.message}`);

    const { error: connectionUpdateError } = await admin
      .from("ad_connections")
      .update({ last_synced_at: new Date().toISOString() })
      .eq("id", connection.id)
      .eq("organization_id", opts.organizationId);
    if (connectionUpdateError) {
      throw new Error(`Failed to update Google connection sync time: ${connectionUpdateError.message}`);
    }

    await writeAuditLog({
      organizationId: opts.organizationId,
      actorUserId: opts.actorUserId ?? null,
      action: "ad_sync.completed",
      entityType: "sync_job",
      entityId: jobId,
      metadata: { records, changes: changeCount, anomalies: anomalyCount, type: opts.type },
    });

  } catch (err) {
    await admin
      .from("sync_jobs")
      .update({ status: "failed", error: String(err), finished_at: new Date().toISOString() })
      .eq("id", jobId);
    throw err;
  }
}

function parseCredentials(raw: unknown): GoogleAdsCredentials {
  // Envelope format: { p: "<iv.tag.ciphertext>" } (or a plain string).
  const envelope = typeof raw === "string" ? raw : (raw as { p?: string } | null)?.p;
  if (!envelope) throw new Error("Missing encrypted credentials on connection");
  return JSON.parse(decrypt(envelope)) as GoogleAdsCredentials;
}
