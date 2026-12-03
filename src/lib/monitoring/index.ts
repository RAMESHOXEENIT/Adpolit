import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Module 38 — System Monitoring
 *
 * Central counters for: API errors, Google/Meta sync errors, AI errors,
 * database errors, failed jobs, response times, token usage.
 *
 * Counters are available in-process for quick diagnostics and durable event
 * records are stored for platform-superadmin review.
 */

type MetricName =
  | "api_error"
  | "google_sync_error"
  | "meta_sync_error"
  | "ai_error"
  | "db_error"
  | "failed_job"
  | "ai_tokens"
  | "http_request";

interface MetricEntry {
  count: number;
  lastValue?: number;
  lastAt: string;
}

const counters = new Map<string, MetricEntry>();

export function trackMetric(name: MetricName | string, value = 1): void {
  const key = String(name);
  const entry = counters.get(key) ?? { count: 0, lastAt: new Date().toISOString() };
  entry.count += value;
  entry.lastValue = value;
  entry.lastAt = new Date().toISOString();
  counters.set(key, entry);

  // Structured log line for log-based alerting.
  console.log(JSON.stringify({ level: "metric", metric: key, value, at: entry.lastAt }));
  void persistMetric(key, value, entry.lastAt);
}

export function getMetrics(): Record<string, MetricEntry> {
  return Object.fromEntries(counters);
}

export async function getRecentMetricEvents(limit = 100) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("system_metrics")
    .select("id, metric, value, recorded_at")
    .order("recorded_at", { ascending: false })
    .limit(Math.min(Math.max(Math.floor(limit), 1), 500));
  if (error?.code === "PGRST205") {
    return { events: [], tableUnavailable: true };
  }
  if (error) throw new Error(`Failed to load monitoring events: ${error.message}`);
  return { events: data ?? [], tableUnavailable: false };
}

async function persistMetric(metric: string, value: number, recordedAt: string): Promise<void> {
  try {
    const admin = createAdminClient();
    const { error } = await admin.from("system_metrics").insert({
      metric,
      value,
      recorded_at: recordedAt,
    });
    if (error) console.error("[monitoring] failed to persist metric", error.message);
  } catch (err) {
    console.error("[monitoring] failed to persist metric", err);
  }
}

/** Wrap a server handler so failures are counted and re-thrown. */
export async function withMonitoring<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const started = Date.now();
  try {
    const result = await fn();
    trackMetric(`${name}.ok`);
    return result;
  } catch (err) {
    trackMetric(`${name}.error`);
    console.error(JSON.stringify({ level: "error", metric: name, error: String(err), durationMs: Date.now() - started }));
    throw err;
  }
}
