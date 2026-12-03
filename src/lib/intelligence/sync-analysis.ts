import type { PerformanceTotals } from "@/lib/analytics/kpi";
import { computeFromRows } from "@/lib/analytics/kpi";
import { detectAnomalies } from "@/lib/intelligence/anomalies";
import { createAdminClient } from "@/lib/supabase/admin";

const PAGE_SIZE = 1000;

export async function recordRecentOrganizationAnomalies(
  admin: ReturnType<typeof createAdminClient>,
  organizationId: string,
  now = new Date()
): Promise<number> {
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const currentEnd = addDays(today, -1);
  const currentStart = addDays(currentEnd, -6);
  const previousEnd = addDays(currentStart, -1);
  const previousStart = addDays(previousEnd, -6);
  const current = await fetchTotals(admin, organizationId, currentStart, currentEnd);
  const previous = await fetchTotals(admin, organizationId, previousStart, previousEnd);
  const candidates = detectAnomalies(computeFromRows(current), computeFromRows(previous));
  if (candidates.length === 0) return 0;

  const startOfToday = today.toISOString();
  const startOfTomorrow = addDays(today, 1).toISOString();
  const { data: existing, error: existingError } = await admin
    .from("anomalies")
    .select("metric, current_value, previous_value")
    .eq("organization_id", organizationId)
    .eq("entity_type", "account")
    .gte("detected_at", startOfToday)
    .lt("detected_at", startOfTomorrow);
  if (existingError) throw new Error(`Failed to check existing anomalies: ${existingError.message}`);

  const rows = candidates
    .filter((candidate) =>
      !(existing ?? []).some(
        (item) =>
          item.metric === candidate.metric &&
          Number(item.current_value) === candidate.current_value &&
          Number(item.previous_value) === candidate.previous_value
      )
    )
    .map((candidate) => ({
      organization_id: organizationId,
      entity_type: "account",
      entity_id: null,
      metric: candidate.metric,
      current_value: candidate.current_value,
      previous_value: candidate.previous_value,
      percentage_change: candidate.percentage_change,
      severity: candidate.severity,
      detected_at: now.toISOString(),
    }));
  if (rows.length === 0) return 0;

  const { error } = await admin.from("anomalies").insert(rows);
  if (error) throw new Error(`Failed to save detected anomalies: ${error.message}`);
  return rows.length;
}

async function fetchTotals(
  admin: ReturnType<typeof createAdminClient>,
  organizationId: string,
  start: Date,
  end: Date
): Promise<Partial<PerformanceTotals>[]> {
  const rows: Partial<PerformanceTotals>[] = [];
  let offset = 0;
  while (true) {
    const { data, error } = await admin
      .from("performance_data")
      .select("spend, impressions, clicks, leads, conversions, conversion_value")
      .eq("organization_id", organizationId)
      .eq("entity_type", "campaign")
      .gte("date", start.toISOString().slice(0, 10))
      .lte("date", end.toISOString().slice(0, 10))
      .order("id", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error(`Failed to load performance for anomaly detection: ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
  }
  return rows;
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}
