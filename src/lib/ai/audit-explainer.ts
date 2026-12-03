import { runChatTurn, type ChatMessage } from "@/lib/ai/client";
import { createClient } from "@/lib/supabase/server";
import { withMonitoring } from "@/lib/monitoring";
import { writeAuditLog } from "@/lib/audit/logger";

/**
 * Module 42 — AI Audit Explainer
 * Generates a plain-language explanation of visibility audit results using the configured AI provider.
 * Advisory only — never claims to have changed anything on the user's site.
 */

interface AuditExplainInput {
  audit: {
    id: string;
    url: string;
    overall_score: number;
    category_scores: Record<string, number>;
    findings: Array<{
      category: string;
      severity: string;
      title: string;
      description: string;
      fix: string;
    }>;
    recommendations: Array<{
      title: string;
      description: string;
      impact: string;
      effort: string;
    }>;
    status: string;
    created_at: string;
  };
  organizationId: string;
  userId: string;
}

interface AuditExplainOutput {
  explanation: string;
  confidence: "high" | "medium" | "low";
  tokensUsed: number;
}

const AUDIT_EXPLAIN_SYSTEM_PROMPT = `You are an SEO and AI visibility expert explaining a website audit report to a business owner.

TASK: Explain the audit results in plain, non-technical language. The user ran a visibility scan on their website and wants to understand what the score means and what to do next.

STRUCTURE (use these exact headers):
OBSERVATION — What the overall score means in plain terms
EVIDENCE — Key numbers from the audit (score, category breakdown, top findings)
POSSIBLE CAUSES — Why the site scored this way (based only on the findings data)
CONTEXT — How this compares to typical small business websites
CONFIDENCE — High/Medium/Low based on data completeness
RECOMMENDATION — Top 3 prioritized actions the user should take

RULES:
- Never claim to have changed anything on the user's website. The user makes all decisions.
- Base every claim on the provided audit data only. Do not invent causes.
- If evidence is insufficient, say so and set confidence to Low.
- Use plain language a small business owner can understand.
- Prioritize actions by impact and effort.`;

function buildAuditEvidencePack(audit: AuditExplainInput["audit"]): unknown {
  const categories = Object.entries(audit.category_scores ?? {}).map(
    ([name, score]) => ({ name, score }),
  );

  const criticalFindings = audit.findings?.filter((f) => f.severity === "critical") ?? [];
  const warningFindings = audit.findings?.filter((f) => f.severity === "warning") ?? [];

  const topRecommendations = audit.recommendations?.slice(0, 5) ?? [];

  return {
    url: audit.url,
    overallScore: audit.overall_score,
    status: audit.status,
    categoryScores: categories,
    findingCounts: {
      critical: criticalFindings.length,
      warning: warningFindings.length,
      info: audit.findings?.filter((f) => f.severity === "info").length ?? 0,
      total: audit.findings?.length ?? 0,
    },
    topFindings: criticalFindings.concat(warningFindings).slice(0, 5).map((f) => ({
      title: f.title,
      severity: f.severity,
      fix: f.fix,
    })),
    recommendations: topRecommendations.map((r) => ({
      title: r.title,
      impact: r.impact,
      effort: r.effort,
    })),
    createdAt: audit.created_at,
  };
}

/**
 * Explains visibility audit results using the configured AI provider.
 * Persists the conversation and returns the structured explanation.
 */
export async function explainAuditResults(
  input: AuditExplainInput,
): Promise<AuditExplainOutput> {
  return withMonitoring("visibility.audit_explain", async () => {
    const { audit, organizationId, userId } = input;
    const supabase = await createClient();

    const evidencePack = buildAuditEvidencePack(audit);

    const userMessage: ChatMessage = {
      role: "user",
      content: `Please explain this website visibility audit for ${audit.url} (score: ${audit.overall_score}/100). What does this mean and what should I fix first?`,
    };

    const { reply, tokensUsed } = await runChatTurn({
      messages: [userMessage],
      contextPack: evidencePack,
      toolCtx: { organizationId, actorUserId: userId },
    });

    // Persist conversation for audit trail and future reference.
    let conversationId: string | null = null;
    const { data: existing } = await supabase
      .from("ai_conversations")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("title", `Visibility Audit: ${new URL(audit.url).hostname}`)
      .maybeSingle();

    if (existing) {
      conversationId = existing.id;
    } else {
      const { data: created } = await supabase
        .from("ai_conversations")
        .insert({
          organization_id: organizationId,
          user_id: userId,
          title: `Visibility Audit: ${new URL(audit.url).hostname}`,
        })
        .select("id")
        .single();
      conversationId = created?.id ?? null;
    }

    if (conversationId) {
      await supabase.from("ai_messages").insert({
        conversation_id: conversationId,
        organization_id: organizationId,
        role: "user",
        content: userMessage.content,
      });
      await supabase.from("ai_messages").insert({
        conversation_id: conversationId,
        organization_id: organizationId,
        role: "assistant",
        content: reply,
        structured: {
          source: "visibility_audit",
          audit_id: audit.id,
          audit_score: audit.overall_score,
          tokens_used: tokensUsed,
        } as never,
      });
    }

    // Audit log entry for compliance.
    await writeAuditLog({
      organizationId,
      actorUserId: userId,
      action: "visibility_audit_explain",
      entityType: "visibility_audit",
      entityId: audit.id,
      metadata: { score: audit.overall_score, url: audit.url },
    });

    return {
      explanation: reply,
      confidence: "medium",
      tokensUsed,
    };
  });
}