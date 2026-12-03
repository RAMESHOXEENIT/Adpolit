import { createClient } from "@/lib/supabase/server";
import { getPlanHistoryStartDate } from "@/lib/usage/tracker";

/**
 * Module 19 — Seasonality
 *
 * CRITICAL distinction the system must preserve:
 *
 *   Observed account history   — "this account's data shows leads dropped
 *                                 in this period in prior years" (evidence)
 *   General industry assumption — "local services are usually slower in
 *                                 December" (weak prior, must be labeled)
 *
 * The AI must NEVER say "leads dropped because it is seasonal" without
 * observed history to support it.
 */

export interface SeasonalityFinding {
  kind: "observed_account_history" | "industry_assumption";
  statement: string;
  /** How many of the past N comparable periods showed the same pattern. */
  occurrences?: number;
  totalChecked?: number;
  confidence: "high" | "medium" | "low";
}

const MS_PER_DAY = 86400000;

/**
 * Check whether a metric decline in `currentRange` has happened in the
 * same calendar window in previous years/months (observed history only).
 */
export async function checkSeasonality(
  organizationId: string,
  currentRange: { start: string; end: string },
  metric: "leads" | "spend" | "clicks" | "conversions" = "leads",
  yearsBack = 2
): Promise<SeasonalityFinding | null> {
  const supabase = await createClient();
  const historyStart = await getPlanHistoryStartDate(organizationId);
  const startMs = new Date(currentRange.start).getTime();
  const endMs = new Date(currentRange.end).getTime();

  const fetchMetric = async (start: string, end: string): Promise<number> => {
    const boundedStart = start > historyStart ? start : historyStart;
    if (boundedStart > end) return 0;
    const { data } = await supabase
      .from("performance_data")
      .select(metric)
      .eq("organization_id", organizationId)
      .gte("date", boundedStart)
      .lte("date", end);
    const rows = (data ?? []) as Array<Record<string, number>>;
    return rows.reduce((sum, row) => sum + (Number(row[metric]) || 0), 0);
  };

  const current = await fetchMetric(currentRange.start, currentRange.end);
  const previousWindow = await fetchMetric(
    new Date(startMs - 7 * MS_PER_DAY).toISOString().slice(0, 10),
    new Date(startMs - 1 * MS_PER_DAY).toISOString().slice(0, 10)
  );
  if (current === 0 && previousWindow === 0) return null;
  const declined = previousWindow > 0 && current < previousWindow * 0.75;

  let occurrences = 0;
  let totalChecked = 0;
  for (let y = 1; y <= yearsBack; y++) {
    const s = new Date(startMs - y * 365 * MS_PER_DAY);
    const e = new Date(endMs - y * 365 * MS_PER_DAY);
    const historical = await fetchMetric(s.toISOString().slice(0, 10), e.toISOString().slice(0, 10));
    if (historical === 0) continue;
    totalChecked++;
    const priorWindow = await fetchMetric(
      new Date(s.getTime() - 7 * MS_PER_DAY).toISOString().slice(0, 10),
      new Date(s.getTime() - 1 * MS_PER_DAY).toISOString().slice(0, 10)
    );
    if (priorWindow > 0 && historical < priorWindow * 0.75) occurrences++;
  }

  if (!declined || totalChecked === 0 || occurrences === 0) return null;

  const ratio = occurrences / totalChecked;
  return {
    kind: "observed_account_history",
    statement: `${metric} have historically dropped during this period in this account. This period's decline is consistent with that pattern (${occurrences} of ${totalChecked} comparable periods checked).`,
    occurrences,
    totalChecked,
    confidence: ratio >= 0.75 ? "high" : ratio >= 0.5 ? "medium" : "low",
  };
}

/**
 * Generic industry prior. Always labeled as an assumption, never as evidence.
 * Extend per industry when new industry configs are added (Module 06).
 */
export function getIndustryAssumption(industry: string, month: number): SeasonalityFinding | null {
  // Example only: month is 1-12.
  if (["chiropractic", "local_services"].includes(industry) && (month === 11 || month === 12)) {
    return {
      kind: "industry_assumption",
      statement:
        "General industry assumption (not from this account's data): local services advertising often slows around the holidays. Treat this as a weak prior, not evidence.",
      confidence: "low",
    };
  }
  return null;
}
