import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";

import { requireOrg } from "@/lib/auth/guards";
import { writeAuditLog } from "@/lib/audit/logger";
import {
  getStripeSettings,
  hasStripeSettings,
  type PaidPlanId,
} from "@/lib/billing/stripe";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Module 35 — User-facing subscription actions (owner only).
 *
 * Actions: cancel | pause | resume
 *
 * Applies the change in Stripe (when a real subscription exists) and in the
 * local billing_customers row; every action is written to audit_logs.
 * Scoped to the caller's own organization — no superadmin required.
 */
type SubscriptionAction = "cancel" | "pause" | "resume";

const VALID_ACTIONS = new Set<SubscriptionAction>(["cancel", "pause", "resume"]);

export async function POST(request: Request) {
  const { organizationId, user, role } = await requireOrg();
  if (role !== "owner") {
    return NextResponse.json(
      { error: "Only the workspace owner can manage the subscription." },
      { status: 403 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as { action?: string };
  const action = body.action as SubscriptionAction;
  if (!action || !VALID_ACTIONS.has(action)) {
    return NextResponse.json(
      { error: 'Invalid action. Use "cancel", "pause", or "resume".' },
      { status: 400 },
    );
  }

  try {
    const admin = createAdminClient();
    // Select paused_at only if the column exists (added in migration 0014).
    // On older databases the column may be missing — fall back gracefully.
    let row: { id: string; plan: string; status: string; paused_at?: string | null; stripe_subscription_id: string | null } | null = null;
    let readError: Error | null = null;
    try {
      const { data, error } = await admin
        .from("billing_customers")
        .select("id, plan, status, paused_at, stripe_subscription_id")
        .eq("organization_id", organizationId)
        .maybeSingle();
      readError = error ?? null;
      row = data ?? null;
    } catch (err) {
      // Column likely missing; retry without paused_at.
      const { data, error } = await admin
        .from("billing_customers")
        .select("id, plan, status, stripe_subscription_id")
        .eq("organization_id", organizationId)
        .maybeSingle();
      readError = error ?? null;
      row = data ? { ...data, paused_at: null } : null;
    }
    if (readError) throw new Error(`Unable to load subscription: ${readError.message}`);
    if (!row) throw new Error("No billing record exists for this workspace.");

    if (action !== "cancel" && row.status !== "active" && row.status !== "trialing") {
      throw new Error(
        `Only active or trialing subscriptions can be ${
          action === "pause" ? "paused" : "resumed"
        }.`,
      );
    }
    if (action === "cancel" && row.status === "canceled") {
      throw new Error("This subscription is already canceled.");
    }
    if (action === "pause" && row.paused_at) {
      throw new Error("This subscription is already paused.");
    }
    if (action === "resume" && !row.paused_at) {
      throw new Error("This subscription is not paused.");
    }

    const subId = row.stripe_subscription_id?.trim() ?? "";
    const isSimulated = !subId || subId.startsWith("sim_");
    let syncedWithStripe = false;

    if (!isSimulated && (await hasStripeSettings())) {
      const { stripe } = await getStripeSettings();
      try {
        if (action === "cancel") {
          await stripe.subscriptions.cancel(subId);
        } else if (action === "pause") {
          await stripe.subscriptions.update(subId, {
            pause_collection: { behavior: "void" },
          });
        } else {
          await stripe.subscriptions.update(subId, { pause_collection: "" });
        }
        syncedWithStripe = true;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const missing = /no such subscription|resource_missing/i.test(message);
        if (!missing) throw new Error(`Stripe rejected the ${action}: ${message}`);
        // Stripe no longer knows this subscription — update the local row only.
      }
    }

    const now = new Date().toISOString();
    const patchBase =
      action === "cancel"
        ? {
            plan: "free" as PaidPlanId | "free",
            status: "canceled" as const,
            updated_at: now,
          }
        : action === "pause"
          ? { updated_at: now }
          : { updated_at: now };

    // Include paused_at only if the column exists; older databases may lack it.
    const patch = row.paused_at !== undefined
      ? { ...patchBase, paused_at: action === "cancel" || action === "resume" ? null : now }
      : patchBase;

    let writeError: Error | null = null;
    try {
      const { error } = await admin
        .from("billing_customers")
        .update(patch)
        .eq("organization_id", organizationId);
      writeError = error ?? null;
    } catch (err) {
      // Retry without paused_at if the column is missing.
      const { error } = await admin
        .from("billing_customers")
        .update(patchBase)
        .eq("organization_id", organizationId);
      writeError = error ?? null;
    }
    if (writeError) throw new Error(`Unable to update the subscription: ${writeError.message}`);

    // Invalidate the usage cache so the billing page reflects the new plan immediately.
    revalidateTag("usage");

    await writeAuditLog({
      organizationId,
      actorUserId: user.id,
      action: `billing.subscription_${action === "cancel" ? "canceled" : action === "pause" ? "paused" : "resumed"}`,
      entityType: "billing",
      entityId: organizationId,
      metadata: { action, syncedWithStripe },
    });

    return NextResponse.json({ ok: true, action, syncedWithStripe });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status = /not exist|not found|no billing record/i.test(message) ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
