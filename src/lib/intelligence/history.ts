import { computeFromRows, type KPIs } from "@/lib/analytics/kpi";
import { getPresetRange, type PeriodPreset } from "@/lib/analytics/periods";
import { createClient } from "@/lib/supabase/server";
import { getPlanHistoryStartDate, getUsage } from "@/lib/usage/tracker";

/**
 * Module 16 — Historical Analysis
 *
 * Answers questions like:
 *  - Has this happened before?
 *  - Is this normal for this account?
 *  - Did the campaign perform similarly last month?
 *  - Is this a recurring pattern?
 *
 * IMPORTANT: "observed account history" (what the data shows) is kept
 * separate from "general industry assumption" (a guess) — the AI must
 * label which one it is using (Module 19).
 */

export async function getKPIsForRange(
  organizationId: string,
  start: string,
  end: string,
  campaignId?: string
): Promise<KPIs> {
  const historyStart = await getPlanHistoryStartDate(organizationId);
  const effectiveStart = start > historyStart ? start : historyStart;
  if (effectiveStart > end) return computeFromRows([]);

  const supabase = await createClient();
  let query = supabase
    .from("performance_data")
    .select("spend, impressions, clicks, leads, conversions, conversion_value")
    .eq("organization_id", organizationId)
    .eq("entity_type", "campaign")
    .gte("date", effectiveStart)
    .lte("date", end);
  if (campaignId) query = query.eq("campaign_id", campaignId);
  const { data, error } = await query;
  if (error) throw new Error(`Unable to load historical performance: ${error.message}`);
  return computeFromRows(data ?? []);
}

/** Fetch both dashboard periods in one request, then aggregate each window separately. */
export async function getKPIsForComparison(
  organizationId: string,
  currentRange: { start: string; end: string },
  previousRange: { start: string; end: string }
): Promise<{ current: KPIs; previous: KPIs }> {
  const historyStart = await getPlanHistoryStartDate(organizationId);
  const requestedStart =
    currentRange.start < previousRange.start ? currentRange.start : previousRange.start;
  const start = requestedStart > historyStart ? requestedStart : historyStart;
  const end = currentRange.end > previousRange.end ? currentRange.end : previousRange.end;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("performance_data")
    .select("date, spend, impressions, clicks, leads, conversions, conversion_value")
    .eq("organization_id", organizationId)
    .eq("entity_type", "campaign")
    .gte("date", start)
    .lte("date", end);

  if (error) throw new Error(`Unable to load dashboard KPI comparison: ${error.message}`);
  const rows = data ?? [];
  return {
    current: computeFromRows(
      rows.filter((row) => row.date >= currentRange.start && row.date <= currentRange.end)
    ),
    previous: computeFromRows(
      rows.filter((row) => row.date >= previousRange.start && row.date <= previousRange.end)
    ),
  };
}

/** KPIs for a named preset (e.g. "30d"). */
export async function getKPIsForPreset(
  organizationId: string,
  preset: PeriodPreset,
  campaignId?: string
): Promise<KPIs> {
  const range = getPresetRange(preset);
  return getKPIsForRange(organizationId, range.start, range.end, campaignId);
}

export interface HistoricalContext {
  /** Same-length window immediately before the current one. */
  previous: KPIs;
  /** The same calendar window 30/60/90 days back — was this seen before? */
  priorOccurrences: Array<{ offsetDays: number; kpis: KPIs }>;
  /** 90-day baseline for this account, to say what is "normal". */
  baseline90d: KPIs;
  baselineDays: number;
}

export async function buildHistoricalContext(
  organizationId: string,
  start: string,
  end: string,
  campaignId?: string
): Promise<HistoricalContext> {
  const startMs = new Date(start).getTime();
  const endMs = new Date(end).getTime();
  const windowDays = Math.max(1, Math.round((endMs - startMs) / 86400000) + 1);
  const usage = await getUsage(organizationId);
  const historyStart = await getPlanHistoryStartDate(organizationId);
  const historyStartMs = new Date(`${historyStart}T00:00:00Z`).getTime();

  const previousStart = new Date(startMs - windowDays * 86400000);
  const previousEnd = new Date(startMs - 86400000);

  const previous =
    previousStart.getTime() < historyStartMs
      ? computeFromRows([])
      : await getKPIsForRange(
          organizationId,
          previousStart.toISOString().slice(0, 10),
          previousEnd.toISOString().slice(0, 10),
          campaignId,
        );

  const priorOccurrences: HistoricalContext["priorOccurrences"] = [];
  for (const offsetDays of [30, 60, 90]) {
    const s = new Date(startMs - offsetDays * 86400000);
    const e = new Date(endMs - offsetDays * 86400000);
    if (s.getTime() < historyStartMs) continue;
    priorOccurrences.push({
      offsetDays,
      kpis: await getKPIsForRange(
        organizationId,
        s.toISOString().slice(0, 10),
        e.toISOString().slice(0, 10),
        campaignId
      ),
    });
  }

  const baselineDays = Math.min(90, usage.limits.dataHistoryDays);
  const baselineStart = new Date(endMs - (baselineDays - 1) * 86400000);
  const baseline90d = await getKPIsForRange(
    organizationId,
    baselineStart.toISOString().slice(0, 10),
    end,
    campaignId
  );

  return { previous, priorOccurrences, baseline90d, baselineDays };
}
