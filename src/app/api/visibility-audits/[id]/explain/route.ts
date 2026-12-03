import { NextResponse } from "next/server";

import { requirePermission } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { explainAuditResults } from "@/lib/ai/audit-explainer";
import { getUsage } from "@/lib/usage/tracker";
import { wouldExceedLimit } from "@/lib/usage/tracker";
import { recordUsage } from "@/lib/usage/tracker";

/**
 * Module 43 — AI Audit Explain Endpoint
 * POST /api/visibility-audits/[id]/explain
 * Generates an AI explanation for a specific visibility audit (plan-quota enforced).
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { organizationId, user } = await requirePermission("reports:view");
    const { id } = await params;

    const supabase = await createClient();

    // Fetch the audit (org-scoped via RLS).
    const { data: audit, error } = await supabase
      .from("visibility_audits")
      .select("*")
      .eq("id", id)
      .eq("organization_id", organizationId)
      .maybeSingle();

    if (error || !audit) {
      return NextResponse.json({ error: "Audit not found" }, { status: 404 });
    }

    if (audit.status !== "completed") {
      return NextResponse.json(
        { error: "Audit must be completed before generating an explanation." },
        { status: 400 },
      );
    }

    // Check AI explanation quota.
    const usage = await getUsage(organizationId);
    if (wouldExceedLimit(usage, "aiTokens")) {
      return NextResponse.json(
        {
          error: `Monthly AI token limit reached (${usage.aiTokensThisMonth}/${usage.limits.aiTokensPerMonth} used). Upgrade your plan for more AI usage.`,
          quota: usage.limits.aiTokensPerMonth,
          used: usage.aiTokensThisMonth,
        },
        { status: 403 },
      );
    }
    if (wouldExceedLimit(usage, "visibilityAuditAi")) {
      return NextResponse.json(
        {
          error: `Monthly AI explanation quota reached (${usage.visibilityAuditAiThisMonth}/${usage.limits.visibilityAuditAiPerMonth} used). Upgrade to Pro or Agency for more AI explanations.`,
          quota: usage.limits.visibilityAuditAiPerMonth,
          used: usage.visibilityAuditAiThisMonth,
        },
        { status: 403 },
      );
    }

    // Generate AI explanation.
    const { explanation, tokensUsed } = await explainAuditResults({
      audit: audit as never,
      organizationId,
      userId: user.id,
    });

    // Do not return an explanation unless usage has been recorded; otherwise
    // repeated metering failures could bypass the monthly quota.
    await recordUsage({
      organizationId,
      metric: "visibility_audit_ai",
      value: 1,
    });
    if (tokensUsed > 0) {
      await recordUsage({
        organizationId,
        metric: "ai_tokens",
        value: tokensUsed,
      });
    }

    return NextResponse.json({ explanation, tokensUsed });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}