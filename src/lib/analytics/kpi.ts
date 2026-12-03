import { percentChange } from "@/lib/utils";

/**
 * Module 12 — KPI Engine
 *
 * Core principle: the APPLICATION calculates metrics — never the AI.
 * The AI only reads these pre-calculated values as evidence.
 *
 * All functions are pure and deterministic so they can be unit tested.
 */

export interface PerformanceTotals {
  spend: number;
  impressions: number;
  clicks: number;
  leads: number;
  conversions: number;
  conversion_value: number;
}

export interface KPIs extends PerformanceTotals {
  /** CTR = Clicks / Impressions × 100 */
  ctr: number | null;
  /** CPC = Spend / Clicks */
  cpc: number | null;
  /** CPL = Spend / Leads */
  cpl: number | null;
  /** CPA = Spend / Conversions */
  cpa: number | null;
  /** CVR = Conversions / Clicks × 100 */
  cvr: number | null;
  /** ROAS = Conversion Value / Spend */
  roas: number | null;
}

function safeDiv(numerator: number, denominator: number | undefined | null): number | null {
  if (denominator === undefined || denominator === null || denominator === 0) return null;
  return numerator / denominator;
}

/** Aggregate raw totals from many performance rows. */
export function sumTotals(rows: Partial<PerformanceTotals>[]): PerformanceTotals {
  return rows.reduce<PerformanceTotals>(
    (acc, row) => ({
      spend: acc.spend + (row.spend ?? 0),
      impressions: acc.impressions + (row.impressions ?? 0),
      clicks: acc.clicks + (row.clicks ?? 0),
      leads: acc.leads + (row.leads ?? 0),
      conversions: acc.conversions + (row.conversions ?? 0),
      conversion_value: acc.conversion_value + (row.conversion_value ?? 0),
    }),
    { spend: 0, impressions: 0, clicks: 0, leads: 0, conversions: 0, conversion_value: 0 }
  );
}

/** Calculate the full KPI set from totals. Nulls mean "not enough data", not zero. */
export function calculateKPIs(totals: PerformanceTotals): KPIs {
  return {
    ...totals,
    ctr: safeDiv(totals.clicks, totals.impressions) !== null ? (totals.clicks / totals.impressions) * 100 : null,
    cpc: safeDiv(totals.spend, totals.clicks),
    cpl: safeDiv(totals.spend, totals.leads),
    cpa: safeDiv(totals.spend, totals.conversions),
    cvr: safeDiv(totals.conversions, totals.clicks) !== null ? (totals.conversions / totals.clicks) * 100 : null,
    roas: safeDiv(totals.conversion_value, totals.spend),
  };
}

/** Convenience: totals + KPIs from raw rows in one call. */
export function computeFromRows(rows: Partial<PerformanceTotals>[]): KPIs {
  return calculateKPIs(sumTotals(rows));
}

/** KPI change between two periods, for period comparison (Module 14). */
export interface KPIChange {
  metric: string;
  current: number | null;
  previous: number | null;
  /** Percentage change; null when the comparison is not possible (e.g. baseline 0). */
  change_pct: number | null;
  /** Directional label for UI. */
  direction: "up" | "down" | "flat" | "unknown";
}

/** Metrics where an increase is good vs. where a decrease is good. */
const HIGHER_IS_BETTER = new Set(["ctr", "conversions", "leads", "conversion_value", "roas", "clicks", "impressions"]);

export function compareKPIs(current: KPIs, previous: KPIs): KPIChange[] {
  const metrics: (keyof KPIs)[] = [
    "spend",
    "leads",
    "clicks",
    "impressions",
    "conversions",
    "conversion_value",
    "ctr",
    "cpc",
    "cpl",
    "cpa",
    "cvr",
    "roas",
  ];

  return metrics.map((metric) => {
    const cur = current[metric];
    const prev = previous[metric];
    const change = percentChange(cur ?? 0, prev);
    let direction: KPIChange["direction"] = "unknown";
    if (change !== null && Math.abs(change) < 0.5) direction = "flat";
    else if (change !== null) {
      const positive = change > 0;
      direction =
        HIGHER_IS_BETTER.has(metric) === positive ? "up" : "down";
    }
    return {
      metric: metric as string,
      current: cur ?? null,
      previous: prev ?? null,
      change_pct: change,
      direction,
    };
  });
}
