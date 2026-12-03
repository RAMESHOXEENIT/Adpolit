import { NextResponse } from "next/server";

import { requireSuperadmin } from "@/lib/auth/guards";
import { writeAuditLog } from "@/lib/audit/logger";
import { manageSubscription, type SubscriptionAction } from "@/lib/admin/subscriptions";

/**
 * Platform superadmin — subscription management actions.
 *
 * Actions: cancel | pause | resume
 *
 * Applies the change in Stripe (when a real subscription exists) and in the
 * local billing_customers row; every action is written to audit_logs.
 */
const VALID_ACTIONS = new Set<SubscriptionAction>(["cancel", "pause", "resume"]);

export async function POST(
  request: Request,
  { params }: { params: Promise<{ organizationId: string }> }
) {
  const { organizationId } = await params;
  const { user: viewer } = await requireSuperadmin();

  const body = (await request.json().catch(() => ({}))) as { action?: string };
  const action = body.action as SubscriptionAction;
  if (!action || !VALID_ACTIONS.has(action)) {
    return NextResponse.json({ error: "Invalid action. Use cancel, pause, or resume." }, { status: 400 });
  }
  if (!/^[0-9a-f-]{36}$/i.test(organizationId)) {
    return NextResponse.json({ error: "Invalid organization id" }, { status: 400 });
  }

  try {
    const result = await manageSubscription(organizationId, action);

    await writeAuditLog({
      organizationId: null,
      actorUserId: viewer.id,
      action: `billing.subscription_${action === "cancel" ? "canceled" : action === "pause" ? "paused" : "resumed"}`,
      entityType: "billing",
      entityId: organizationId,
      metadata: { action, synced_with_stripe: result.syncedWithStripe },
    });

    return NextResponse.json({ ok: true, action, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status = /not exist|not found|no billing record/i.test(message) ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}