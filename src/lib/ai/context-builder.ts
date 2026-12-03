import type { BusinessProfile } from "@/types/database";
import { compareKPIs, type KPIs } from "@/lib/analytics/kpi";
import { getComparisonRange, getPresetRange, type PeriodPreset } from "@/lib/analytics/periods";
import { buildHistoricalContext } from "@/lib/intelligence/history";
import { getRecentChanges } from "@/lib/intelligence/changes";
import { getRecentAnomalies } from "@/lib/intelligence/anomalies";
import { getBusinessEventsInRange } from "@/lib/intelligence/business-events";
import { checkSeasonality, type SeasonalityFinding } from "@/lib/intelligence/seasonality";
import { getKPIsForRange } from "@/lib/intelligence/history";
import { getPlanHistoryStartDate } from "@/lib/usage/tracker";

/**
 * Module 20 — AI Context Builder
 *
 * When a user asks "Why did my CPL increase?", the system — not the AI —
 * assembles exactly the evidence required:
 *
 *   current KPIs → previous KPIs → comparison → campaign changes
 *   → anomalies → historical performance → business events → seasonality
 *
 * The AI receives this as structured evidence. It never queries the DB itself.
 */

export interface AiContextPack {
  question: string;
  period: { current: { start: string; end: string }; previous: { start: string; end: string } };
  business: {
    name: string;
    industry: string;
    primary_goal: string | null;
    primary_conversion: string | null;
    monthly_ad_budget: number | null;
  } | null;
  currentKpis: KPIs;
  previousKpis: KPIs;
  kpiComparison: ReturnType<typeof compareKPIs>;
  campaignChanges: unknown[];
  anomalies: unknown[];
  historical: Awaited<ReturnType<typeof buildHistoricalContext>>;
  businessEvents: unknown[];
  seasonality: SeasonalityFinding | null;
}

export async function buildAiContext(opts: {
  organizationId: string;
  question: string;
  preset?: PeriodPreset;
  campaignId?: string;
  businessProfile?: BusinessProfile | null;
}): Promise<AiContextPack> {
  const preset = opts.preset ?? "30d";
  const requestedCurrent = getPresetRange(preset);
  const historyStart = await getPlanHistoryStartDate(opts.organizationId);
  const current = {
    ...requestedCurrent,
    start: requestedCurrent.start > historyStart ? requestedCurrent.start : historyStart,
  };
  const requestedPrevious =
    getComparisonRange(preset) ?? getPresetRange(preset === "7d" ? "last_week" : "last_month");
  const previous = requestedPrevious.start >= historyStart
    ? requestedPrevious
    : {
        start: historyStart,
        end: new Date(new Date(`${historyStart}T00:00:00Z`).getTime() - 86400000)
          .toISOString()
          .slice(0, 10),
      };

  const currentKpis = await getKPIsForRange(opts.organizationId, current.start, current.end, opts.campaignId);
  const previousKpis = await getKPIsForRange(opts.organizationId, previous.start, previous.end, opts.campaignId);

  const [changes, anomalies, historical, events, seasonality] = await Promise.all([
    getRecentChanges(opts.organizationId, 30, opts.campaignId),
    getRecentAnomalies(opts.organizationId, 30),
    buildHistoricalContext(opts.organizationId, current.start, current.end, opts.campaignId),
    getBusinessEventsInRange(opts.organizationId, current.start, current.end),
    checkSeasonality(opts.organizationId, current),
  ]);

  const profile = opts.businessProfile ?? null;

  return {
    question: opts.question,
    period: { current, previous },
    business: profile
      ? {
          name: profile.business_name,
          industry: profile.industry,
          primary_goal: profile.primary_goal,
          primary_conversion: profile.primary_conversion,
          monthly_ad_budget: profile.monthly_ad_budget,
        }
      : null,
    currentKpis,
    previousKpis,
    kpiComparison: compareKPIs(currentKpis, previousKpis),
    campaignChanges: changes,
    anomalies,
    historical,
    businessEvents: events,
    seasonality,
  };
}
