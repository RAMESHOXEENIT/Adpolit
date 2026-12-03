import type { Anomaly, Severity } from "@/types/database";
import { computeFromRows, type KPIs } from "@/lib/analytics/kpi";
import { createClient } from "@/lib/supabase/server";
import { getUsage } from "@/lib/usage/tracker";

/**
 * Module 17 — Anomaly Detection
 *
 * Detects unusual changes and stores them as evidence records:
 *   metric, current_value, previous_value, percentage_change, severity, detected_at
 *
 * Thresholds are config-driven so they can be tuned per plan/industry later.
 */

export interface AnomalyRule {
  metric: keyof KPIs;
  /** Minimum absolute percentage change required to flag. */
  thresholdPct: number;
  /** Whether an increase or decrease is the problem direction. */
  badDirection: "up" | "down";
  label: string;
}

export const DEFAULT_RULES: AnomalyRule[] = [
  { metric: "cpl", thresholdPct: 25, badDirection: "up", label: "CPL increased significantly" },
  { metric: "leads", thresholdPct: 25, badDirection: "down", label: "Leads dropped" },
  { metric: "spend", thresholdPct: 30, badDirection: "up", label: "Spend increased" },
  { metric: "ctr", thresholdPct: 25, badDirection: "down", label: "CTR dropped" },
  { metric: "cpc", thresholdPct: 25, badDirection: "up", label: "CPC increased" },
  { metric: "cpa", thresholdPct: 25, badDirection: "up", label: "CPA increased" },
  { metric: "conversions", thresholdPct: 30, badDirection: "down", label: "Conversions dropped" },
];

function severityFor(pct: number, threshold: number): Severity {
  if (pct >= threshold * 2) return "critical";
  if (pct >= threshold * 1.4) return "warning";
  return "info";
}

export interface DetectedAnomaly {
  metric: string;
  label: string;
  current_value: number;
  previous_value: number;
  percentage_change: number;
  severity: Severity;
}

/** Compare two KPI snapshots and return anomalies (pure — unit-testable). */
export function detectAnomalies(current: KPIs, previous: KPIs, rules = DEFAULT_RULES): DetectedAnomaly[] {
  const results: DetectedAnomaly[] = [];

  for (const rule of rules) {
    const cur = current[rule.metric];
    const prev = previous[rule.metric];
    if (cur === null || prev === null || prev === 0) continue;

    const pct = ((cur - prev) / prev) * 100;
    const crossesThreshold = Math.abs(pct) >= rule.thresholdPct;
    const wrongDirection = rule.badDirection === "up" ? pct > 0 : pct < 0;
    if (!crossesThreshold || !wrongDirection) continue;

    results.push({
      metric: rule.metric,
      label: rule.label,
      current_value: cur,
      previous_value: prev,
      percentage_change: pct,
      severity: severityFor(Math.abs(pct), rule.thresholdPct),
    });
  }

  // Campaign stopped is a structural anomaly, not a metric one.
  if (previous.clicks > 0 && current.clicks === 0 && current.spend === 0) {
    results.push({
      metric: "clicks",
      label: "Campaign stopped receiving traffic",
      current_value: 0,
      previous_value: previous.clicks,
      percentage_change: -100,
      severity: "critical",
    });
  }

  return results;
}

/** Persist detected anomalies for an organization (called after sync). */
export async function runAnomalyDetection(
  organizationId: string,
  currentRange: { start: string; end: string },
  previousRange: { start: string; end: string },
  campaignId?: string
): Promise<DetectedAnomaly[]> {
  const supabase = await createClient();

  const fetchRange = async (r: { start: string; end: string }) => {
    let q = supabase
      .from("performance_data")
      .select("spend, impressions, clicks, leads, conversions, conversion_value")
      .eq("organization_id", organizationId)
      .eq("entity_type", "campaign")
      .gte("date", r.start)
      .lte("date", r.end);
    if (campaignId) q = q.eq("campaign_id", campaignId);
    const { data, error } = await q;
    if (error) throw new Error(`Unable to load performance for anomaly detection: ${error.message}`);
    return computeFromRows(data ?? []);
  };

  const current = await fetchRange(currentRange);
  const previous = await fetchRange(previousRange);
  const anomalies = detectAnomalies(current, previous);

  if (anomalies.length > 0) {
    const { error } = await supabase.from("anomalies").insert(
      anomalies.map((a) => ({
        organization_id: organizationId,
        entity_type: campaignId ? "campaign" : "account",
        entity_id: campaignId ?? null,
        metric: a.metric,
        current_value: a.current_value,
        previous_value: a.previous_value,
        percentage_change: a.percentage_change,
        severity: a.severity,
        detected_at: new Date().toISOString(),
      }))
    );
    if (error) throw new Error(`Unable to save detected anomalies: ${error.message}`);
  }

  return anomalies;
}

const getRecentAnomaliesCached = async (
  organizationId: string,
  sinceDays: number,
  limit?: number
): Promise<Anomaly[]> => {
  const supabase = await createClient();
  const since = new Date(Date.now() - sinceDays * 86400000).toISOString();
  let query = supabase
    .from("anomalies")
    .select("*")
    .eq("organization_id", organizationId)
    .gte("detected_at", since)
    .order("detected_at", { ascending: false });
  if (limit !== undefined) query = query.limit(limit);
  const { data, error } = await query;
  if (error) throw new Error(`Unable to load recent anomalies: ${error.message}`);
  return data ?? [];
};

export async function getRecentAnomalies(
  organizationId: string,
  sinceDays = 30,
  limit?: number
): Promise<Anomaly[]> {
  const usage = await getUsage(organizationId);
  const allowedDays = Math.min(Math.max(1, sinceDays), usage.limits.dataHistoryDays);
  return getRecentAnomaliesCached(organizationId, allowedDays, limit);
}
