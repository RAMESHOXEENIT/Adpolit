import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

import { requireSuperadmin } from "@/lib/auth/guards";
import { updatePlanConfiguration } from "@/lib/billing/plans";
import type { PlanId } from "@/lib/billing/stripe";

const VALID_PLANS = new Set<PlanId>(["free", "pro", "agency"]);

export async function POST(request: Request) {
  await requireSuperadmin();

  const body = (await request.json().catch(() => ({}))) as {
    plan?: unknown;
    aiTokensPerMonth?: unknown;
    connectedAccounts?: unknown;
    reportsPerMonth?: unknown;
    dataHistoryDays?: unknown;
    visibilityAuditsPerMonth?: unknown;
    visibilityAuditAiPerMonth?: unknown;
  };

  if (typeof body.plan !== "string" || !VALID_PLANS.has(body.plan as PlanId)) {
    return NextResponse.json({ error: "Choose Free, Pro, or Agency." }, { status: 400 });
  }
  if (
    typeof body.aiTokensPerMonth !== "number" ||
    typeof body.connectedAccounts !== "number" ||
    typeof body.reportsPerMonth !== "number" ||
    typeof body.dataHistoryDays !== "number" ||
    typeof body.visibilityAuditsPerMonth !== "number" ||
    typeof body.visibilityAuditAiPerMonth !== "number"
  ) {
    return NextResponse.json({ error: "All plan limit values are required." }, { status: 400 });
  }

  try {
    await updatePlanConfiguration(body.plan as PlanId, {
      aiTokensPerMonth: body.aiTokensPerMonth,
      connectedAccounts: body.connectedAccounts,
      reportsPerMonth: body.reportsPerMonth,
      dataHistoryDays: body.dataHistoryDays,
      visibilityAuditsPerMonth: body.visibilityAuditsPerMonth,
      visibilityAuditAiPerMonth: body.visibilityAuditAiPerMonth,
    });
    revalidatePath("/");
    revalidatePath("/settings/billing");
    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to save plan limits";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
