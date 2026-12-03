import type { JsonBase, Provider } from "@/types/database";

/**
 * Module 10 — Data Normalization
 *
 * Google Ads and Meta Ads have different hierarchies and field names.
 * Everything the app stores uses ONE common structure, so the KPI engine,
 * AI tools, reports and UI work identically across providers.
 *
 * Google:      Customer → Campaign → AdGroup → Ad
 * Meta:        Business → AdAccount → Campaign → AdSet → Ad
 * Normalized:  connection → campaign → ad_group → ad
 */

export interface NormalizedCampaign {
  external_id: string;
  name: string;
  status: "enabled" | "paused" | "removed" | "archived";
  objective: string | null;
  budget: number | null;
  currency: string;
  start_date: string | null;
  end_date: string | null;
  metadata: JsonBase;
}

export interface NormalizedAdGroup {
  external_id: string;
  name: string;
  status: string;
  metadata: JsonBase;
}

export interface NormalizedAd {
  external_id: string;
  name: string;
  status: string;
  type: string | null;
  headlines: string[];
  descriptions: string[];
  final_url: string | null;
  metadata: JsonBase;
}

export interface NormalizedDailyMetrics {
  date: string; // YYYY-MM-DD
  spend: number;
  impressions: number;
  clicks: number;
  leads: number;
  conversions: number;
  conversion_value: number;
}

/** Raw shape returned by the Google Ads API (subset we rely on). */
export interface GoogleCampaignRaw {
  customer: {
    currency_code?: string;
  };
  campaign: {
    id: string;
    name: string;
    status: string;
    bidding_strategy_type?: string;
    campaign_budget?: { amount_micros?: string };
    start_date?: string;
    end_date?: string;
  };
  metrics: {
    cost_micros?: string;
    impressions?: string;
    clicks?: string;
    conversions?: string;
    conversion_value?: string;
  };
  segments: {
    date: string;
  };
  leads?: number;
}

const GOOGLE_STATUS_MAP: Record<string, NormalizedCampaign["status"]> = {
  ENABLED: "enabled",
  PAUSED: "paused",
  REMOVED: "removed",
  ARCHIVED: "archived",
};

export function normalizeGoogleCampaign(raw: GoogleCampaignRaw, currency: string): NormalizedCampaign {
  return {
    external_id: String(raw.campaign.id),
    name: raw.campaign.name,
    status: GOOGLE_STATUS_MAP[raw.campaign.status] ?? "paused",
    objective: raw.campaign.bidding_strategy_type ?? null,
    budget: raw.campaign.campaign_budget?.amount_micros
      ? Number(raw.campaign.campaign_budget.amount_micros) / 1_000_000
      : null,
    currency,
    start_date: raw.campaign.start_date ?? null,
    end_date: raw.campaign.end_date ?? null,
    metadata: { provider: "google" satisfies Provider, raw_status: raw.campaign.status },
  };
}

export function normalizeGoogleMetrics(
  raw: GoogleCampaignRaw["metrics"],
  date: string,
  leads = 0
): NormalizedDailyMetrics {
  return {
    date,
    spend: Number(raw.cost_micros ?? 0) / 1_000_000,
    impressions: Number(raw.impressions ?? 0),
    clicks: Number(raw.clicks ?? 0),
    leads,
    conversions: Number(raw.conversions ?? 0),
    conversion_value: Number(raw.conversion_value ?? 0),
  };
}

/** Raw shape returned by the Meta Marketing API (subset we rely on). */
export interface MetaCampaignRaw {
  id: string;
  name: string;
  status: string;
  objective?: string;
  daily_budget?: string;
  currency?: string;
  created_time?: string;
}

export interface MicrosoftCampaignRaw {
  id: string;
  name: string;
  status: string;
  currency: string;
}

export interface MicrosoftMetricsRaw {
  date: string;
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number;
  conversion_value: number;
}

const META_STATUS_MAP: Record<string, NormalizedCampaign["status"]> = {
  ACTIVE: "enabled",
  PAUSED: "paused",
  DELETED: "removed",
  ARCHIVED: "archived",
};

export function normalizeMetaCampaign(raw: MetaCampaignRaw): NormalizedCampaign {
  const currency = raw.currency ?? "USD";
  const minorUnitDigits = new Intl.NumberFormat("en", {
    style: "currency",
    currency,
  }).resolvedOptions().maximumFractionDigits ?? 2;
  const currencyScale = 10 ** minorUnitDigits;

  return {
    external_id: raw.id,
    name: raw.name,
    status: META_STATUS_MAP[raw.status] ?? "paused",
    objective: raw.objective ?? null,
    budget: raw.daily_budget ? Number(raw.daily_budget) / currencyScale : null,
    currency,
    start_date: raw.created_time?.slice(0, 10) ?? null,
    end_date: null,
    metadata: { provider: "meta" satisfies Provider, raw_status: raw.status },
  };
}

const MICROSOFT_STATUS_MAP: Record<string, NormalizedCampaign["status"]> = {
  active: "enabled",
  enabled: "enabled",
  paused: "paused",
  deleted: "removed",
  removed: "removed",
  archived: "archived",
};

export function normalizeMicrosoftCampaign(raw: MicrosoftCampaignRaw): NormalizedCampaign {
  return {
    external_id: raw.id,
    name: raw.name,
    status: MICROSOFT_STATUS_MAP[raw.status.toLowerCase()] ?? "paused",
    objective: null,
    budget: null,
    currency: raw.currency,
    start_date: null,
    end_date: null,
    metadata: { provider: "microsoft", raw_status: raw.status },
  };
}

export function normalizeMicrosoftMetrics(raw: MicrosoftMetricsRaw): NormalizedDailyMetrics {
  return {
    date: raw.date,
    spend: raw.spend,
    impressions: raw.impressions,
    clicks: raw.clicks,
    leads: Math.round(raw.conversions),
    conversions: raw.conversions,
    conversion_value: raw.conversion_value,
  };
}

/**
 * Generic normalizer entry point: pass provider + raw payload,
 * get the shared structure back. Extend as APIs evolve.
 */
export function normalizeCampaign(
  provider: Provider,
  raw: GoogleCampaignRaw | MetaCampaignRaw | MicrosoftCampaignRaw,
  currency = "USD"
): NormalizedCampaign {
  if (provider === "google") return normalizeGoogleCampaign(raw as GoogleCampaignRaw, currency);
  if (provider === "meta") return normalizeMetaCampaign(raw as MetaCampaignRaw);
  return normalizeMicrosoftCampaign(raw as MicrosoftCampaignRaw);
}
