import { normalizeMetaCampaign, type NormalizedCampaign, type NormalizedDailyMetrics } from "@/lib/normalization";

/**
 * Module 28 — Meta Marketing API client.
 *
 * Tokens are used server-side only. Campaigns and daily insights are paginated
 * so the sync does not silently stop at Meta's first page.
 */

const GRAPH = "https://graph.facebook.com/v26.0";

export interface MetaAdAccount {
  id: string;
  name: string;
  currency: string;
  account_status: number;
  amount_spent: string;
  balance: string;
}

interface GraphPage<T> {
  data?: T[];
  paging?: { next?: string };
}

interface MetaPermission {
  permission: string;
  status: string;
}

interface MetaAction {
  action_type?: string;
  value?: string;
}

interface MetaCampaignRow {
  id: string;
  name: string;
  status: string;
  effective_status?: string;
  objective?: string;
  daily_budget?: string;
  start_time?: string;
  stop_time?: string;
}

interface MetaAdSetRow {
  id: string;
  name: string;
  status: string;
  effective_status?: string;
  campaign_id: string;
}

interface MetaAdRow {
  id: string;
  name: string;
  status: string;
  effective_status?: string;
  configured_status?: string;
  adset_id: string;
  campaign_id: string;
  creative?: {
    title?: string;
    body?: string;
    link_url?: string;
  };
}

interface MetaInsightRow {
  campaign_id: string;
  date_start: string;
  spend?: string;
  impressions?: string;
  clicks?: string;
  actions?: MetaAction[];
  action_values?: MetaAction[];
}

export class MetaMarketingClient {
  constructor(
    private readonly accessToken: string,
    private readonly expiresAt?: number
  ) {
    if (!accessToken) throw new Error("Missing Meta access token");
  }

  private async request<T>(url: URL | string): Promise<T> {
    if (this.expiresAt !== undefined && this.expiresAt <= Date.now() + 60_000) {
      throw new Error("Meta access token has expired; reconnect the Meta Ads account");
    }
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Meta API error ${response.status}: ${await response.text()}`);
    }
    return (await response.json()) as T;
  }

  private async get<T>(path: string, params: Record<string, string> = {}): Promise<T> {
    const url = new URL(`${GRAPH}/${path}`);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    url.searchParams.set("access_token", this.accessToken);
    return this.request<T>(url);
  }

  private async post<T>(path: string, params: Record<string, string>): Promise<T> {
    if (this.expiresAt !== undefined && this.expiresAt <= Date.now() + 60_000) {
      throw new Error("Meta access token has expired; reconnect the Meta Ads account");
    }
    const url = new URL(`${GRAPH}/${path}`);
    const body = new URLSearchParams({ ...params, access_token: this.accessToken });
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      cache: "no-store",
      redirect: "error",
    });
    if (!response.ok) {
      throw new Error(`Meta API error ${response.status}: ${await response.text()}`);
    }
    return (await response.json()) as T;
  }

  private async getAll<T>(path: string, params: Record<string, string> = {}): Promise<T[]> {
    let page = await this.get<GraphPage<T>>(path, params);
    const rows = [...(page.data ?? [])];
    while (page.paging?.next) {
      const nextPage = new URL(page.paging.next);
      if (nextPage.origin !== new URL(GRAPH).origin) {
        throw new Error("Meta returned an unexpected pagination URL");
      }
      page = await this.request<GraphPage<T>>(nextPage);
      rows.push(...(page.data ?? []));
    }
    return rows;
  }

  async getCampaignStatus(campaignId: string): Promise<string> {
    assertCampaignId(campaignId);
    const campaign = await this.get<{ status: string }>(campaignId, { fields: "status" });
    if (!campaign.status) throw new Error("Meta did not return a campaign status");
    return campaign.status.toUpperCase();
  }

  async requirePermission(permission: "ads_management"): Promise<void> {
    const permissions = await this.getAll<MetaPermission>("me/permissions", { limit: "100" });
    if (!permissions.some((item) => item.permission === permission && item.status === "granted")) {
      throw new Error(`Meta permission "${permission}" is required; reconnect the account and grant it`);
    }
  }

  async updateCampaignStatus(campaignId: string, status: "ACTIVE" | "PAUSED"): Promise<void> {
    assertCampaignId(campaignId);
    const result = await this.post<{ success?: boolean }>(campaignId, { status });
    if (result.success !== true) throw new Error("Meta did not confirm the campaign status update");
  }

  /** Ad accounts available to the connected user. */
  async listAdAccounts(): Promise<MetaAdAccount[]> {
    return this.getAll<MetaAdAccount>("me/adaccounts", {
      fields: "id,name,currency,account_status,amount_spent,balance",
      limit: "100",
    });
  }

  /** Campaign metadata and campaign-level daily insights for a date range. */
  async getCampaigns(
    adAccountId: string,
    startDate: string,
    endDate: string,
    currency: string
  ): Promise<Array<{ campaign: NormalizedCampaign; metrics: NormalizedDailyMetrics[] }>> {
    const accountId = adAccountId.replace(/^act_/, "").replace(/\D/g, "");
    if (!accountId) throw new Error("Invalid Meta ad account ID");
    if (!isDate(startDate) || !isDate(endDate) || startDate > endDate) {
      throw new Error("Invalid Meta insights date range");
    }

    const path = `act_${accountId}`;
    const [campaignRows, insights] = await Promise.all([
      this.getAll<MetaCampaignRow>(`${path}/campaigns`, {
        fields: "id,name,status,objective,daily_budget,start_time,stop_time",
        limit: "100",
      }),
      this.getAll<MetaInsightRow>(`${path}/insights`, {
        fields: "campaign_id,date_start,spend,impressions,clicks,actions,action_values",
        level: "campaign",
        time_increment: "1",
        time_range: JSON.stringify({ since: startDate, until: endDate }),
        limit: "500",
      }),
    ]);

    const metricsByCampaign = new Map<string, NormalizedDailyMetrics[]>();
    for (const row of insights) {
      const leads = actionValue(row.actions, [
        "lead",
        "offsite_conversion.fb_pixel_lead",
        "onsite_conversion.lead",
        "onsite_conversion.lead_grouped",
      ]);
      const purchases = actionValue(row.actions, [
        "purchase",
        "omni_purchase",
        "offsite_conversion.fb_pixel_purchase",
      ]);
      const daily: NormalizedDailyMetrics = {
        date: row.date_start,
        spend: numeric(row.spend),
        impressions: numeric(row.impressions),
        clicks: numeric(row.clicks),
        leads,
        conversions: purchases || leads,
        conversion_value: actionValue(
          row.action_values,
          ["purchase", "omni_purchase", "offsite_conversion.fb_pixel_purchase"]
        ),
      };
      const campaignMetrics = metricsByCampaign.get(row.campaign_id) ?? [];
      campaignMetrics.push(daily);
      metricsByCampaign.set(row.campaign_id, campaignMetrics);
    }

    return campaignRows.map((row) => ({
      campaign: normalizeMetaCampaign({
        id: row.id,
        name: row.name,
        status: row.status,
        objective: row.objective,
        daily_budget: row.daily_budget,
        currency,
        created_time: row.start_time,
      }),
      metrics: metricsByCampaign.get(row.id) ?? [],
    }));
  }

  /** Ad sets and ads are synced separately so draft and paused ads remain visible. */
  async getAdSets(adAccountId: string): Promise<MetaAdSetRow[]> {
    const accountId = adAccountId.replace(/^act_/, "").replace(/\D/g, "");
    if (!accountId) throw new Error("Invalid Meta ad account ID");
    return this.getAll<MetaAdSetRow>(`act_${accountId}/adsets`, {
      fields: "id,name,status,effective_status,campaign_id",
      limit: "100",
    });
  }

  async getAds(adAccountId: string): Promise<MetaAdRow[]> {
    const accountId = adAccountId.replace(/^act_/, "").replace(/\D/g, "");
    if (!accountId) throw new Error("Invalid Meta ad account ID");
    return this.getAll<MetaAdRow>(`act_${accountId}/ads`, {
      fields: "id,name,status,effective_status,configured_status,adset_id,campaign_id,creative{title,body,link_url}",
      limit: "100",
    });
  }
}

function numeric(value: string | undefined): number {
  const result = Number(value ?? 0);
  if (!Number.isFinite(result)) throw new Error("Meta returned a non-numeric insight value");
  return result;
}

function actionValue(actions: MetaAction[] | undefined, preferredTypes: string[]): number {
  if (!actions) return 0;
  for (const type of preferredTypes) {
    const action = actions.find((item) => item.action_type === type);
    if (action) return numeric(action.value);
  }
  return 0;
}

function isDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

function assertCampaignId(value: string): void {
  if (!/^\d+$/.test(value)) throw new Error("Invalid Meta campaign ID");
}
