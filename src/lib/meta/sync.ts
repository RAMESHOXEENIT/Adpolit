import type { SyncJob } from "@/types/database";
import { createAdminClient } from "@/lib/supabase/admin";
import { MetaMarketingClient } from "@/lib/meta/marketing-client";
import { parseMetaCredentials } from "@/lib/meta/credentials";
import { writeAuditLog } from "@/lib/audit/logger";
import { recordRecentOrganizationAnomalies } from "@/lib/intelligence/sync-analysis";

type SyncType = SyncJob["type"];

interface MetaConnection {
  id: string;
  organization_id: string;
  provider: string;
  provider_account_id: string;
  account_label: string | null;
  credentials: unknown;
}

export async function startMetaSync(opts: {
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

  if (error || !job) throw new Error(`Failed to create Meta sync job: ${error?.message}`);

  void runMetaSync(job.id, opts).catch(async (err) => {
    await admin
      .from("sync_jobs")
      .update({ status: "failed", error: String(err), finished_at: new Date().toISOString() })
      .eq("id", job.id);
  });

  return job.id;
}

async function runMetaSync(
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
      .select("id, organization_id, provider, provider_account_id, account_label, credentials")
      .eq("id", opts.connectionId)
      .eq("organization_id", opts.organizationId)
      .eq("provider", "meta")
      .single();

    if (error || !connection) throw new Error("Meta connection not found");
    if (connection.provider_account_id.startsWith("pending_selection:")) {
      throw new Error("Select a Meta ad account before syncing");
    }

    const credentials = parseMetaCredentials((connection as unknown as MetaConnection).credentials);
    if (credentials.expires_at && credentials.expires_at <= Date.now()) {
      throw new Error("Meta access token expired. Reconnect Meta Ads to continue syncing.");
    }

    const days = opts.days ?? (opts.type === "initial" || opts.type === "historical" ? 90 : 7);
    const endDate = new Date();
    const startDate = new Date(Date.now() - days * 86400000);
    const end = endDate.toISOString().slice(0, 10);
    const start = startDate.toISOString().slice(0, 10);

    const client = new MetaMarketingClient(credentials.access_token, credentials.expires_at);
    const accounts = await client.listAdAccounts();
    const account = accounts.find((item) => item.id === connection.provider_account_id);
    if (!account) {
      throw new Error("Selected Meta ad account is no longer available. Reconnect or select another account.");
    }

    const rows = await client.getCampaigns(connection.provider_account_id, start, end, account.currency);
    const campaignRows = rows.map(({ campaign }) => ({
      organization_id: opts.organizationId,
      connection_id: connection.id,
      provider: "meta" as const,
      external_id: campaign.external_id,
      name: campaign.name,
      status: campaign.status,
      objective: campaign.objective,
      budget: campaign.budget,
      currency: campaign.currency,
      start_date: campaign.start_date,
      end_date: campaign.end_date,
      metadata: campaign.metadata,
    }));

    if (campaignRows.length === 0) {
      await finishMetaSync(admin, jobId, connection.id, 0, opts);
      return;
    }

    const { data: savedCampaigns, error: campaignError } = await admin
      .from("campaigns")
      .upsert(campaignRows, { onConflict: "connection_id,external_id" })
      .select("id, external_id");
    if (campaignError || !savedCampaigns) {
      throw new Error(`Failed to save Meta campaigns: ${campaignError?.message ?? "No rows returned"}`);
    }

    const campaignIds = new Map(savedCampaigns.map((campaign) => [campaign.external_id, campaign.id]));
    const metaAdSets = await client.getAdSets(connection.provider_account_id);
    const adGroupRows = metaAdSets.flatMap((adSet) => {
      const campaignId = campaignIds.get(adSet.campaign_id);
      if (!campaignId) return [];
      return [{
        organization_id: opts.organizationId,
        campaign_id: campaignId,
        provider: "meta" as const,
        external_id: adSet.id,
        name: adSet.name,
        status: (adSet.effective_status ?? adSet.status).toLowerCase(),
        metadata: {
          raw_status: adSet.status,
          effective_status: adSet.effective_status ?? adSet.status,
        },
      }];
    });
    const savedAdGroups = [];
    for (let index = 0; index < adGroupRows.length; index += 500) {
      const { data, error: adGroupError } = await admin
        .from("ad_groups")
        .upsert(adGroupRows.slice(index, index + 500), { onConflict: "campaign_id,external_id" })
        .select("id, external_id");
      if (adGroupError || !data) {
        throw new Error(`Failed to save Meta ad sets: ${adGroupError?.message ?? "No rows returned"}`);
      }
      savedAdGroups.push(...data);
    }

    const adGroupIds = new Map(savedAdGroups.map((group) => [group.external_id, group.id]));
    const metaAds = await client.getAds(connection.provider_account_id);
    const adRows = metaAds.flatMap((ad) => {
      const adGroupId = adGroupIds.get(ad.adset_id);
      if (!adGroupId) return [];
      const status = ad.configured_status ?? ad.effective_status ?? ad.status;
      return [{
        organization_id: opts.organizationId,
        ad_group_id: adGroupId,
        provider: "meta" as const,
        external_id: ad.id,
        name: ad.name || ad.creative?.title || `Meta ad ${ad.id}`,
        status: status.toLowerCase(),
        type: null,
        headlines: ad.creative?.title ? [ad.creative.title] : [],
        descriptions: ad.creative?.body ? [ad.creative.body] : [],
        final_url: ad.creative?.link_url ?? null,
        metadata: {
          raw_status: ad.status,
          effective_status: ad.effective_status ?? null,
          configured_status: ad.configured_status ?? null,
          campaign_id: ad.campaign_id,
        },
      }];
    });
    for (let index = 0; index < adRows.length; index += 500) {
      const { error: adError } = await admin
        .from("ads")
        .upsert(adRows.slice(index, index + 500), { onConflict: "ad_group_id,external_id" });
      if (adError) throw new Error(`Failed to save Meta ads: ${adError.message}`);
    }

    const performanceRows = rows.flatMap(({ campaign, metrics }) => {
      const campaignId = campaignIds.get(campaign.external_id);
      if (!campaignId) return [];
      return metrics.map((daily) => ({
        organization_id: opts.organizationId,
        entity_type: "campaign" as const,
        campaign_id: campaignId,
        provider: "meta" as const,
        date: daily.date,
        spend: daily.spend,
        impressions: daily.impressions,
        clicks: daily.clicks,
        leads: daily.leads,
        conversions: daily.conversions,
        conversion_value: daily.conversion_value,
      }));
    });

    let records = campaignRows.length + adGroupRows.length + adRows.length;
    for (let index = 0; index < performanceRows.length; index += 500) {
      const batch = performanceRows.slice(index, index + 500);
      const { error: performanceError } = await admin
        .from("performance_data")
        .upsert(batch, { onConflict: "campaign_id,date" });
      if (performanceError) {
        throw new Error(`Failed to save Meta performance data: ${performanceError.message}`);
      }
      records += batch.length;
    }

    await finishMetaSync(admin, jobId, connection.id, records, opts);
  } catch (err) {
    await admin
      .from("sync_jobs")
      .update({ status: "failed", error: String(err), finished_at: new Date().toISOString() })
      .eq("id", jobId);
    throw err;
  }
}

async function finishMetaSync(
  admin: ReturnType<typeof createAdminClient>,
  jobId: string,
  connectionId: string,
  records: number,
  opts: { organizationId: string; type: SyncType; actorUserId?: string }
): Promise<void> {
  const anomalyCount = await recordRecentOrganizationAnomalies(admin, opts.organizationId);
  const now = new Date().toISOString();
  const { error: jobError } = await admin
    .from("sync_jobs")
    .update({ status: "completed", records_synced: records, finished_at: now })
    .eq("id", jobId);
  if (jobError) throw new Error(`Failed to complete Meta sync job: ${jobError.message}`);

  const { error: connectionError } = await admin
    .from("ad_connections")
    .update({ last_synced_at: now })
    .eq("id", connectionId)
    .eq("organization_id", opts.organizationId);
  if (connectionError) throw new Error(`Failed to update Meta connection: ${connectionError.message}`);

  await writeAuditLog({
    organizationId: opts.organizationId,
    actorUserId: opts.actorUserId ?? null,
    action: "ad_sync.completed",
    entityType: "sync_job",
    entityId: jobId,
    metadata: { provider: "meta", records, anomalies: anomalyCount, type: opts.type },
  });
}
