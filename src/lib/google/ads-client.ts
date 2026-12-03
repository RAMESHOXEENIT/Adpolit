import { env } from "@/lib/config/env";
import { refreshAccessToken } from "@/lib/google/oauth";

/**
 * Module 07/09 — Google Ads API client.
 *
 * Uses the Google Ads REST API (v25) with:
 *  - OAuth bearer token (refreshed on expiry)
 *  - developer token from a Google Ads API manager account
 *  - login-customer-id header for MCC access
 *
 * The client is server-only. Tokens are decrypted per request and never
 * touch the frontend.
 */

export interface GoogleAdsCredentials {
  access_token: string;
  refresh_token: string;
  client_id: string;
  client_secret: string;
  developer_token: string;
  login_customer_id?: string;
  expires_at?: number; // epoch ms
}

export interface GoogleAdGroupRow {
  campaign: { id: string };
  ad_group: { id: string; name: string; status: string };
}

export interface GoogleAdRow {
  campaign: { id: string };
  ad_group: { id: string };
  ad_group_ad: {
    status: string;
    ad: {
      id: string;
      type: string;
      final_urls?: string[];
      responsive_search_ad?: {
        headlines?: Array<{ text: string }>;
        descriptions?: Array<{ text: string }>;
      };
    };
  };
}

const API_VERSION = "v25";
const BASE_URL = `https://googleads.googleapis.com/${API_VERSION}`;

export class GoogleAdsClient {
  private accessToken: string;
  private refreshToken: string;
  private credentials: GoogleAdsCredentials;
  private expiresAt?: number;

  constructor(credentials: GoogleAdsCredentials) {
    if (
      !credentials.access_token ||
      !credentials.refresh_token ||
      !credentials.client_id ||
      !credentials.client_secret ||
      !credentials.developer_token
    ) {
      throw new Error("Google Ads credentials are incomplete. Reconnect with your Google app credentials.");
    }
    this.credentials = { ...credentials };
    this.accessToken = credentials.access_token;
    this.refreshToken = credentials.refresh_token;
    this.expiresAt = credentials.expires_at;
  }

  private async ensureToken(): Promise<void> {
    if (this.expiresAt && Date.now() < this.expiresAt - 60_000) return;
    const tokens = await refreshAccessToken(this.refreshToken, {
      clientId: this.credentials.client_id,
      clientSecret: this.credentials.client_secret,
    });
    this.accessToken = tokens.access_token;
    if (tokens.refresh_token) this.refreshToken = tokens.refresh_token;
    this.credentials.access_token = tokens.access_token;
    this.credentials.refresh_token = this.refreshToken;
    this.expiresAt = tokens.expires_in ? Date.now() + tokens.expires_in * 1000 : undefined;
    this.credentials.expires_at = this.expiresAt;
  }

  getCredentials(): GoogleAdsCredentials {
    return { ...this.credentials };
  }

  /** Run a GAQL query against a customer account. */
  async query<T>(customerId: string, gaql: string): Promise<T[]> {
    await this.ensureToken();
    const res = await fetch(`${BASE_URL}/customers/${sanitizeCustomerId(customerId)}/googleAds:searchStream`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        "Developer-Token": this.credentials.developer_token,
        ...((this.credentials.login_customer_id || env.google.loginCustomerId)
          ? { "Login-Customer-Id": sanitizeCustomerId(this.credentials.login_customer_id || env.google.loginCustomerId) }
          : {}),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query: gaql }),
    });

    if (!res.ok) {
      throw new Error(`Google Ads API error ${res.status}: ${await res.text()}`);
    }

    const json = (await res.json()) as Array<{ results: T[] }>;
    return json.flatMap((batch) => batch.results ?? []);
  }

  /** List accessible customer accounts (Module 08). */
  async listAccessibleCustomers(): Promise<Array<{ id: string; name: string; currency: string; status: string }>> {
    await this.ensureToken();
    const response = await fetch(`${BASE_URL}/customers:listAccessibleCustomers`, {
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        "Developer-Token": this.credentials.developer_token,
        ...((this.credentials.login_customer_id || env.google.loginCustomerId)
          ? { "Login-Customer-Id": sanitizeCustomerId(this.credentials.login_customer_id || env.google.loginCustomerId) }
          : {}),
      },
      cache: "no-store",
    });
    if (!response.ok) {
      throw new Error(`Google Ads account discovery failed ${response.status}: ${await response.text()}`);
    }

    const { resourceNames } = (await response.json()) as { resourceNames?: string[] };
    const customerIds = (resourceNames ?? []).map((resourceName) => {
      const match = /^customers\/(\d+)$/.exec(resourceName);
      if (!match) throw new Error("Google Ads returned an invalid customer resource name");
      return match[1];
    });

    const accounts: Array<{ id: string; name: string; currency: string; status: string }> = [];
    for (const id of customerIds) {
      const [customer] = await this.query<{
        customer: { id: string; descriptive_name: string; currency_code: string; status: string };
      }>(
        id,
        `SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.status
         FROM customer`
      );
      if (!customer) continue;
      accounts.push({
        id: customer.customer.id,
        name: customer.customer.descriptive_name || `Google Ads ${id}`,
        currency: customer.customer.currency_code,
        status: customer.customer.status,
      });
    }
    return accounts;
  }

  /** Fetch campaigns + performance for a date range (Module 09). */
  async getCampaigns(customerId: string, startDate: string, endDate: string) {
    const [rows, leadRows] = await Promise.all([
      this.query<{
        customer: { currency_code: string };
        campaign: {
          id: string;
          name: string;
          status: string;
          bidding_strategy_type?: string;
          campaign_budget?: { amount_micros?: string };
          start_date: string;
          end_date: string;
        };
        metrics: {
          cost_micros: string;
          impressions: string;
          clicks: string;
          conversions: string;
          conversion_value: string;
        };
        segments: { date: string };
      }>(
        customerId,
        `SELECT customer.currency_code, campaign.id, campaign.name, campaign.status,
                campaign.bidding_strategy_type, campaign.campaign_budget.amount_micros,
                campaign.start_date, campaign.end_date, segments.date,
                metrics.cost_micros, metrics.impressions, metrics.clicks,
                metrics.conversions, metrics.conversion_value
         FROM campaign
         WHERE segments.date BETWEEN '${startDate}' AND '${endDate}'
           AND campaign.status != 'REMOVED'`
      ),
      this.query<{
        campaign: { id: string };
        metrics: { conversions: string };
        segments: { date: string };
      }>(
        customerId,
        `SELECT campaign.id, segments.date, metrics.conversions
         FROM campaign
         WHERE segments.date BETWEEN '${startDate}' AND '${endDate}'
           AND segments.conversion_action_category = 'LEAD'
           AND campaign.status != 'REMOVED'`
      ),
    ]);

    const leadsByCampaignDate = new Map<string, number>();
    for (const row of leadRows) {
      const key = `${row.campaign.id}:${row.segments.date}`;
      leadsByCampaignDate.set(key, (leadsByCampaignDate.get(key) ?? 0) + Number(row.metrics.conversions ?? 0));
    }
    return rows.map((row) => ({
      ...row,
      leads: leadsByCampaignDate.get(`${row.campaign.id}:${row.segments.date}`) ?? 0,
    }));
  }

  async getAdGroups(customerId: string): Promise<GoogleAdGroupRow[]> {
    return this.query<GoogleAdGroupRow>(
      customerId,
      `SELECT campaign.id, ad_group.id, ad_group.name, ad_group.status
       FROM ad_group
       WHERE ad_group.status != 'REMOVED'`
    );
  }

  async getAds(customerId: string): Promise<GoogleAdRow[]> {
    return this.query<GoogleAdRow>(
      customerId,
      `SELECT campaign.id, ad_group.id, ad_group_ad.status,
              ad_group_ad.ad.id, ad_group_ad.ad.type, ad_group_ad.ad.final_urls,
              ad_group_ad.ad.responsive_search_ad.headlines,
              ad_group_ad.ad.responsive_search_ad.descriptions
       FROM ad_group_ad
       WHERE ad_group_ad.status != 'REMOVED'`
    );
  }

  async getCampaignStatus(customerId: string, campaignId: string): Promise<string> {
    const safeCampaignId = requireNumericId(campaignId, "campaign");
    const [row] = await this.query<{ campaign: { status: string } }>(
      customerId,
      `SELECT campaign.status FROM campaign WHERE campaign.id = ${safeCampaignId}`
    );
    if (!row) throw new Error("Google Ads campaign was not found");
    return row.campaign.status;
  }

  async updateCampaignStatus(
    customerId: string,
    campaignId: string,
    status: "ENABLED" | "PAUSED"
  ): Promise<void> {
    const safeCustomerId = requireNumericId(customerId, "customer");
    const safeCampaignId = requireNumericId(campaignId, "campaign");
    await this.ensureToken();
    const response = await fetch(`${BASE_URL}/customers/${safeCustomerId}/campaigns:mutate`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        "Developer-Token": this.credentials.developer_token,
        ...((this.credentials.login_customer_id || env.google.loginCustomerId)
          ? { "Login-Customer-Id": sanitizeCustomerId(this.credentials.login_customer_id || env.google.loginCustomerId) }
          : {}),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        operations: [
          {
            update: {
              resourceName: `customers/${safeCustomerId}/campaigns/${safeCampaignId}`,
              status,
            },
            updateMask: "status",
          },
        ],
      }),
    });
    if (!response.ok) {
      throw new Error(`Google Ads campaign update failed ${response.status}: ${await response.text()}`);
    }
  }
}

function sanitizeCustomerId(id: string): string {
  return id.replace(/\D/g, "");
}

function requireNumericId(id: string, label: string): string {
  const safe = sanitizeCustomerId(id);
  if (!safe || safe !== id) throw new Error(`Invalid Google Ads ${label} ID`);
  return safe;
}
