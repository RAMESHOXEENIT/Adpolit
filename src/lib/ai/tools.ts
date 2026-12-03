import { getPresetRange } from "@/lib/analytics/periods";
import { getPlanHistoryStartDate } from "@/lib/usage/tracker";

/**
 * Module 21 — AI Tool Layer
 *
 * The AI gets a fixed list of read-only tools. It does NOT receive
 * unrestricted database access. Every tool:
 *   - is scoped to the caller's organization (RLS + explicit org filter)
 *   - returns plain JSON evidence
 *   - is logged to audit_logs (Module 37)
 */

export interface AiToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, { type: string; description?: string; required?: boolean }>;
}

export const AI_TOOLS: AiToolDefinition[] = [
  {
    name: "get_account_summary",
    description: "KPI totals for the account over a date range.",
    parameters: {
      start: { type: "string", description: "YYYY-MM-DD", required: true },
      end: { type: "string", description: "YYYY-MM-DD", required: true },
    },
  },
  {
    name: "get_campaigns",
    description: "List campaigns with status and budget.",
    parameters: {},
  },
  {
    name: "get_campaign_performance",
    description: "KPIs per campaign for a date range.",
    parameters: {
      start: { type: "string", description: "YYYY-MM-DD", required: true },
      end: { type: "string", description: "YYYY-MM-DD", required: true },
    },
  },
  {
    name: "compare_periods",
    description: "Compare two date ranges and return % change per KPI.",
    parameters: {
      current_start: { type: "string", required: true },
      current_end: { type: "string", required: true },
      previous_start: { type: "string", required: true },
      previous_end: { type: "string", required: true },
    },
  },
  {
    name: "get_campaign_changes",
    description: "Budget/status/targeting changes detected in the last N days.",
    parameters: { days: { type: "number" } },
  },
  { name: "get_anomalies", description: "Detected anomalies in the last N days.", parameters: { days: { type: "number" } } },
  {
    name: "get_historical_performance",
    description: "Historical KPIs for pattern comparison.",
    parameters: { days: { type: "number" } },
  },
  {
    name: "get_business_events",
    description: "User-recorded business events overlapping a date range.",
    parameters: { start: { type: "string", required: true }, end: { type: "string", required: true } },
  },
  { name: "get_seasonality", description: "Observed seasonal patterns from account history.", parameters: {} },
];

export type ToolContext = { organizationId: string; actorUserId?: string };

export function resolveDateRange(args: Record<string, unknown>): { start: string; end: string } {
  const fallback = getPresetRange("30d");
  return {
    start: String(args.start ?? fallback.start),
    end: String(args.end ?? fallback.end),
  };
}

/** Execute a whitelisted tool. Unknown tools are rejected. */
export async function executeAiTool(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolContext
): Promise<unknown> {
  const org = ctx.organizationId;

  switch (name) {
    case "get_account_summary": {
      const r = resolveDateRange(args);
      const { getKPIsForRange } = await import("@/lib/intelligence/history");
      return { range: r, kpis: await getKPIsForRange(org, r.start, r.end) };
    }
    case "get_campaigns": {
      const { createClient } = await import("@/lib/supabase/server");
      const supabase = await createClient();
      const { data } = await supabase
        .from("campaigns")
        .select("id, name, status, budget, currency, provider, external_id")
        .eq("organization_id", org)
        .order("name");
      return data ?? [];
    }
    case "get_campaign_performance": {
      const r = resolveDateRange(args);
      const historyStart = await getPlanHistoryStartDate(org);
      const start = r.start > historyStart ? r.start : historyStart;
      const { createClient } = await import("@/lib/supabase/server");
      const { computeFromRows } = await import("@/lib/analytics/kpi");
      const supabase = await createClient();
      const { data } = await supabase
        .from("performance_data")
        .select("campaign_id, campaigns(name), spend, impressions, clicks, leads, conversions, conversion_value")
        .eq("organization_id", org)
        .gte("date", start)
        .lte("date", r.end);
      const byCampaign = new Map<string, Record<string, unknown>[]>();
      for (const row of data ?? []) {
        const id = String(row.campaign_id);
        if (!byCampaign.has(id)) byCampaign.set(id, []);
        byCampaign.get(id)!.push(row);
      }
      return Array.from(byCampaign.entries()).map(([campaign_id, rows]) => ({
        campaign_id,
        name: (rows[0] as { campaigns?: { name?: string } }).campaigns?.name ?? null,
        kpis: computeFromRows(rows),
      }));
    }
    case "compare_periods": {
      const { getKPIsForRange } = await import("@/lib/intelligence/history");
      const { compareKPIs } = await import("@/lib/analytics/kpi");
      const cur = await getKPIsForRange(org, String(args.current_start), String(args.current_end));
      const prev = await getKPIsForRange(org, String(args.previous_start), String(args.previous_end));
      return compareKPIs(cur, prev);
    }
    case "get_campaign_changes": {
      const { getRecentChanges } = await import("@/lib/intelligence/changes");
      return getRecentChanges(org, Number(args.days ?? 30));
    }
    case "get_anomalies": {
      const { getRecentAnomalies } = await import("@/lib/intelligence/anomalies");
      return getRecentAnomalies(org, Number(args.days ?? 30));
    }
    case "get_historical_performance": {
      const days = Number(args.days ?? 90);
      const { buildHistoricalContext } = await import("@/lib/intelligence/history");
      const end = new Date();
      const start = new Date(Date.now() - days * 86400000);
      return buildHistoricalContext(org, start.toISOString().slice(0, 10), end.toISOString().slice(0, 10));
    }
    case "get_business_events": {
      const r = resolveDateRange(args);
      const { getBusinessEventsInRange } = await import("@/lib/intelligence/business-events");
      return getBusinessEventsInRange(org, r.start, r.end);
    }
    case "get_seasonality": {
      const r = resolveDateRange(args);
      const { checkSeasonality } = await import("@/lib/intelligence/seasonality");
      return checkSeasonality(org, r);
    }
    default:
      throw new Error(`Unknown AI tool: ${name}`);
  }
}
