import type { Recommendation, Severity, Confidence, JsonBase } from "@/types/database";
import { buildObservation, assessConfidence, buildContextNotes } from "@/lib/ai/reasoning";
import type { AiContextPack } from "@/lib/ai/context-builder";
import { createClient } from "@/lib/supabase/server";

/**
 * Module 25 — Recommendation Engine
 *
 * Produces STRUCTURED recommendations:
 *   Problem → Evidence → Possible cause → Recommendation → Risk → Confidence
 *
 * The recommendation is always advisory. It is never an executed action.
 */

export interface StructuredRecommendation {
  title: string;
  problem: string;
  evidence: string[];
  possible_cause: string;
  recommendation: string;
  risk: Severity;
  confidence: Confidence;
}

export function buildRecommendation(context: AiContextPack): StructuredRecommendation {
  const { observation, evidence } = buildObservation(context);
  const confidence = assessConfidence(context);
  const cplChange = context.kpiComparison.find((c) => c.metric === "cpl")?.change_pct ?? 0;
  const spendChange = context.kpiComparison.find((c) => c.metric === "spend")?.change_pct ?? 0;

  const cpc = context.kpiComparison.find((c) => c.metric === "cpc")?.change_pct;
  const cvr = context.kpiComparison.find((c) => c.metric === "cvr")?.change_pct;

  let possible_cause = "Insufficient evidence to state a cause; investigation is needed first.";
  if (cplChange >= 10 && typeof cpc === "number" && typeof cvr === "number" && cpc >= 10 && cvr <= -10) {
    possible_cause = "Traffic became more expensive while conversion performance declined.";
  } else if (cplChange >= 10 && typeof cpc === "number" && cpc >= 10) {
    possible_cause = "Traffic cost increased (CPC up), pushing CPL higher.";
  } else if (cplChange >= 10 && typeof cvr === "number" && cvr <= -10) {
    possible_cause = "Conversion rate declined, producing fewer leads from the same traffic.";
  }

  const risk: Severity =
    Math.abs(spendChange) >= 30 || Math.abs(cplChange) >= 40 ? "critical" : Math.abs(cplChange) >= 20 ? "warning" : "info";

  return {
    title: cplChange >= 10 ? "CPL increased — investigate efficiency" : "Performance change detected",
    problem: observation,
    evidence,
    possible_cause,
    recommendation:
      "Review recent targeting and search terms, landing-page conversion performance, and any recent campaign changes before adjusting budget or bids.",
    risk,
    confidence,
  };
}

/** Persist a recommendation for the Recommendation Center (Module 26). */
export async function saveRecommendation(
  organizationId: string,
  rec: StructuredRecommendation,
  anomalyId?: string | null
): Promise<Recommendation> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("recommendations")
    .insert({
      organization_id: organizationId,
      anomaly_id: anomalyId ?? null,
      title: rec.title,
      problem: rec.problem,
      evidence: rec.evidence as unknown as JsonBase,
      possible_cause: rec.possible_cause,
      recommendation: rec.recommendation,
      risk: rec.risk,
      confidence: rec.confidence,
      status: "open",
    })
    .select("*")
    .single();
  if (error || !data) {
    throw new Error(`Unable to save recommendation: ${error?.message ?? "No record returned."}`);
  }
  return data as Recommendation;
}

export async function listRecommendations(
  organizationId: string,
  status?: Recommendation["status"]
): Promise<Recommendation[]> {
  const supabase = await createClient();
  let q = supabase
    .from("recommendations")
    .select("*")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false });
  if (status) q = q.eq("status", status);
  const { data, error } = await q;
  if (error) throw new Error(`Unable to load recommendations: ${error.message}`);
  return (data as Recommendation[]) ?? [];
}

/** Module 26 — user decision on a recommendation (accept/reject/dismiss/complete). */
export async function decideRecommendation(
  organizationId: string,
  recommendationId: string,
  decision: Recommendation["status"],
  userId: string
): Promise<void> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("recommendations")
    .update({
      status: decision,
      decided_by: userId,
      decided_at: new Date().toISOString(),
    })
    .eq("organization_id", organizationId)
    .eq("id", recommendationId)
    .select("id")
    .maybeSingle();
  if (error) throw new Error(`Unable to update recommendation: ${error.message}`);
  if (!data) throw new Error("Recommendation not found.");
}
