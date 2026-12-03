import type { Confidence } from "@/types/database";
import type { AiContextPack } from "@/lib/ai/context-builder";

/**
 * Module 22 — AI Reasoning Engine
 *
 * Enforced reasoning structure:
 *
 *   OBSERVATION → EVIDENCE → POSSIBLE CAUSES → CONTEXT CHECK
 *        → CONFIDENCE → RECOMMENDATION
 *
 * Rules:
 *  - Every observation must cite measured values (from the KPI engine).
 *  - Possible causes must be tied to evidence; no invented causes.
 *  - If evidence is insufficient, confidence drops to "low" and the
 *    recommendation is "investigate", not "act".
 *  - The AI must not present a recommendation as an executed action.
 */

export interface ReasoningInput {
  context: AiContextPack;
}

export interface ReasoningOutput {
  observation: string;
  evidence: string[];
  possible_causes: string[];
  context_notes: string[];
  confidence: Confidence;
  recommendation: string;
}

/** Extract the biggest KPI movers as the factual observation (deterministic). */
export function buildObservation(context: AiContextPack): { observation: string; evidence: string[] } {
  const movers = context.kpiComparison
    .filter((c) => c.change_pct !== null && Math.abs(c.change_pct) >= 10)
    .sort((a, b) => Math.abs(b.change_pct ?? 0) - Math.abs(a.change_pct ?? 0));

  const evidence = movers.slice(0, 6).map(
    (m) =>
      `${m.metric.toUpperCase()}: ${formatVal(m.current)} vs ${formatVal(m.previous)} previous period (${sign(m.change_pct)}${Math.abs(m.change_pct ?? 0).toFixed(1)}%)`
  );

  const top = movers[0];
  const observation = top
    ? `${top.metric.toUpperCase()} changed ${sign(top.change_pct)}${Math.abs(top.change_pct ?? 0).toFixed(1)}% (${formatVal(top.previous)} → ${formatVal(top.current)}).`
    : "No significant KPI changes detected in the selected period.";

  return { observation, evidence };
}

/** Determine confidence from the amount and quality of available evidence. */
export function assessConfidence(context: AiContextPack): Confidence {
  let score = 0;
  if (context.kpiComparison.some((c) => c.change_pct !== null && Math.abs(c.change_pct) >= 10)) score += 1;
  if (context.campaignChanges.length > 0) score += 1;
  if (context.anomalies.length > 0) score += 1;
  if (context.businessEvents.length > 0) score += 1;
  if (context.seasonality) score += 1;

  if (score >= 3) return "high";
  if (score >= 1) return "medium";
  return "low";
}

export function buildContextNotes(context: AiContextPack): string[] {
  const notes: string[] = [];
  if (context.businessEvents.length > 0) {
    notes.push(`Business events overlapping the period: ${context.businessEvents.length} recorded by the user.`);
  }
  if (context.seasonality) {
    notes.push(`Seasonality (${context.seasonality.kind}): ${context.seasonality.statement}`);
  }
  if (context.campaignChanges.length > 0) {
    notes.push(`${context.campaignChanges.length} campaign change(s) detected in the last 30 days.`);
  }
  if (notes.length === 0) notes.push("No business events, campaign changes, or seasonal patterns found for this period.");
  return notes;
}

/** Compose the full structured reasoning result (evidence-first, no invented causes). */
export function reason(input: ReasoningInput): ReasoningOutput {
  const { context } = input;
  const { observation, evidence } = buildObservation(context);
  const confidence = assessConfidence(context);
  const context_notes = buildContextNotes(context);

  // Possible causes are derived from evidence only.
  const possible_causes: string[] = [];
  const cpc = context.kpiComparison.find((c) => c.metric === "cpc");
  const cvr = context.kpiComparison.find((c) => c.metric === "cvr");
  const cpl = context.kpiComparison.find((c) => c.metric === "cpl");

  if (cpl && (cpl.change_pct ?? 0) >= 10) {
    if (cpc && cvr && (cpc.change_pct ?? 0) >= 10 && (cvr.change_pct ?? 0) <= -10) {
      possible_causes.push(
        "Higher traffic cost combined with lower conversion performance may have contributed to the CPL increase."
      );
    } else if (cpc && (cpc.change_pct ?? 0) >= 10) {
      possible_causes.push("Traffic became more expensive (CPC up), which raises CPL even with unchanged conversion rate.");
    } else if (cvr && (cvr.change_pct ?? 0) <= -10) {
      possible_causes.push("Conversion rate declined, so the same traffic produced fewer leads.");
    }
  }

  const changeWithBudget = context.campaignChanges.find(
    (c) => (c as { field?: string }).field === "budget"
  );
  if (changeWithBudget) {
    possible_causes.push("A budget change was detected in this period; higher budgets can increase spend at the cost of efficiency.");
  }

  if (possible_causes.length === 0) {
    possible_causes.push(
      "Insufficient evidence to state a cause. More data or a longer comparison window is needed."
    );
  }

  const recommendation =
    confidence === "low"
      ? "Investigate before acting: extend the comparison window, verify tracking, and check recent targeting or landing-page changes."
      : "Review search terms/targeting, landing-page conversion performance, and recent campaign changes before making budget or bid decisions.";

  return { observation, evidence, possible_causes, context_notes, confidence, recommendation };
}

function formatVal(v: number | null | undefined): string {
  if (v === null || v === undefined) return "n/a";
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
}

function sign(v: number | null | undefined): string {
  if (v === null || v === undefined) return "";
  return v >= 0 ? "+" : "";
}
