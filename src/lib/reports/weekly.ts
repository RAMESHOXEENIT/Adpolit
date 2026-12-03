import type { Anomaly, Report } from "@/types/database";
import { compareKPIs } from "@/lib/analytics/kpi";
import { getPresetRange, type PeriodPreset } from "@/lib/analytics/periods";
import { getKPIsForRange } from "@/lib/intelligence/history";
import { getRecentChanges } from "@/lib/intelligence/changes";
import { getRecentAnomalies } from "@/lib/intelligence/anomalies";
import { buildRecommendation } from "@/lib/ai/recommendations";
import { buildAiContext } from "@/lib/ai/context-builder";
import { createClient } from "@/lib/supabase/server";

/**
 * Module 30 — Weekly AI Report
 * Sections: performance summary, KPI changes, important campaign changes,
 * anomalies, historical context, recommendations.
 */

export type ReportType = "weekly" | "monthly" | "campaign" | "lead_generation" | "executive" | "custom";

export interface ReportSection {
  heading: string;
  content: string | string[];
}

export interface ReportContent {
  sections: ReportSection[];
}

export async function generateReport(opts: {
  organizationId: string;
  userId: string;
  type: ReportType;
  preset?: PeriodPreset;
}): Promise<Report | null> {
  const preset = opts.preset ?? (opts.type === "monthly" ? "month" : "7d");
  const current = getPresetRange(preset);
  const previous = getPresetRange(preset === "7d" ? "last_week" : "last_month");

  const [curKpis, prevKpis, changes, anomalies, context] = await Promise.all([
    getKPIsForRange(opts.organizationId, current.start, current.end),
    getKPIsForRange(opts.organizationId, previous.start, previous.end),
    getRecentChanges(opts.organizationId, 7),
    getRecentAnomalies(opts.organizationId, 7),
    buildAiContext({ organizationId: opts.organizationId, question: "weekly report", preset }),
  ]);

  const comparison = compareKPIs(curKpis, prevKpis);
  const rec = buildRecommendation(context);

  const sections: ReportSection[] = [
    {
      heading: "Performance summary",
      content: `Spend $${curKpis.spend.toFixed(2)}, ${curKpis.leads} leads, CPL ${curKpis.cpl !== null ? "$" + curKpis.cpl.toFixed(2) : "n/a"} for ${current.start} → ${current.end}.`,
    },
    {
      heading: "KPI changes vs previous period",
      content: comparison
        .filter((c) => c.change_pct !== null)
        .map((c) => `${c.metric.toUpperCase()}: ${c.current !== null ? round(c.current) : "n/a"} (${(c.change_pct ?? 0) >= 0 ? "+" : ""}${(c.change_pct ?? 0).toFixed(1)}%)`),
    },
    {
      heading: "Important campaign changes",
      content:
        changes.length === 0
          ? ["No campaign changes detected in the last 7 days."]
          : changes.slice(0, 10).map((c: { campaigns?: { name?: string } | null; field: string; change_type: string }) => `${c.campaigns?.name ?? "Campaign"}: ${c.field} ${c.change_type}`),
    },
    {
      heading: "Anomalies",
      content:
        anomalies.length === 0
          ? ["No anomalies detected."]
          : anomalies.slice(0, 10).map((a: Anomaly) => `${a.metric.toUpperCase()} ${a.percentage_change >= 0 ? "+" : ""}${a.percentage_change.toFixed(1)}% (${a.severity})`),
    },
    {
      heading: "Historical context",
      content: `${context.historical.baselineDays}-day available-history baseline CPL: ${context.historical.baseline90d.cpl !== null ? "$" + context.historical.baseline90d.cpl.toFixed(2) : "n/a"}.`,
    },
    {
      heading: "Recommendations",
      content: [`${rec.title} — ${rec.recommendation} (confidence: ${rec.confidence}, risk: ${rec.risk})`],
    },
  ];

  const supabase = await createClient();
  const { data } = await supabase
    .from("reports")
    .insert({
      organization_id: opts.organizationId,
      type: opts.type,
      title: `${opts.type.charAt(0).toUpperCase() + opts.type.slice(1)} report ${current.start} → ${current.end}`,
      period_start: current.start,
      period_end: current.end,
      status: "ready",
      content: { sections } as unknown as Record<string, unknown>,
      generated_by: opts.userId,
    })
    .select("*")
    .single();

  return (data as Report) ?? null;
}

function round(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}
