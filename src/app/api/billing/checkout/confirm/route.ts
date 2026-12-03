import { NextRequest, NextResponse } from "next/server";

import { requireOrg } from "@/lib/auth/guards";
import { writeAuditLog } from "@/lib/audit/logger";
import type { PaidPlanId } from "@/lib/billing/stripe";
import { getStripeSettings } from "@/lib/billing/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import type Stripe from "stripe";

/**
 * Module 35 — Checkout confirmation on return.
 *
 * Stripe redirects the customer here after a successful checkout with
 * `session_id={CHECKOUT_SESSION_ID}`. The server retrieves the session from
 * Stripe (an outbound request, which works even when the app itself is not
 * publicly reachable) and writes the same `billing_customers` row the webhook
 * would. This makes sandbox payments activate immediately on localhost where
 * the Stripe webhook cannot arrive; in production the webhook remains the
 * primary path and this route is idempotent with it.
 */

function billingPageUrl(status: string): string {
  return `/settings/billing?status=${encodeURIComponent(status)}`;
}

export async function GET(request: NextRequest) {
  const { user, organizationId } = await requireOrg();
  const sessionId = request.nextUrl.searchParams.get("session_id") ?? "";
  if (!sessionId.startsWith("cs_")) {
    return NextResponse.redirect(new URL(billingPageUrl("invalid_session"), request.url));
  }

  try {
    const { stripe } = await getStripeSettings();
    const session = await stripe.checkout.sessions.retrieve(sessionId, {
      expand: ["subscription"],
    });

    // Ownership check: the session must belong to the caller's workspace.
    if (session.metadata?.organization_id !== organizationId) {
      return NextResponse.redirect(new URL(billingPageUrl("session_mismatch"), request.url));
    }
    if (session.payment_status !== "paid" && session.payment_status !== "no_payment_required") {
      return NextResponse.redirect(new URL(billingPageUrl("unpaid"), request.url));
    }

    const subscription = session.subscription;
    if (!subscription || typeof subscription === "string") {
      return NextResponse.redirect(new URL(billingPageUrl("no_subscription"), request.url));
    }

    const requestedPlan = session.metadata?.plan;
    const plan: PaidPlanId = requestedPlan === "agency" ? "agency" : "pro";
    await saveSubscription(organizationId, session.customer, subscription, plan, session.payment_status);
    await recordPayment(organizationId, user.id, session);

    await writeAuditLog({
      organizationId,
      actorUserId: null,
      action: "billing.subscription_confirmed",
      entityType: "billing",
      entityId: subscription.id,
      metadata: { via: "checkout_return", status: subscription.status, plan },
    });

    return NextResponse.redirect(new URL(billingPageUrl("success"), request.url));
  } catch (error) {
    console.error("Unable to confirm checkout session", error);
    return NextResponse.redirect(new URL(billingPageUrl("confirm_failed"), request.url));
  }
}

async function saveSubscription(
  organizationId: string,
  customer: string | Stripe.Customer | Stripe.DeletedCustomer | null,
  subscription: Stripe.Subscription,
  fallbackPlan: PaidPlanId,
  paymentStatus?: string
): Promise<void> {
  const status =
    subscription.status === "active"
      ? "active"
      : subscription.status === "trialing"
        ? "trialing"
        : subscription.status === "past_due"
          ? "past_due"
          : subscription.status === "incomplete"
            ? "incomplete"
            : "canceled";

  // A paid checkout means the customer has paid, so activate the plan even if
  // Stripe still reports the subscription as "incomplete" (e.g. delayed webhook
  // or async payment methods). The status field keeps the real Stripe value.
  const isPaid = paymentStatus === "paid" || paymentStatus === "no_payment_required";
  const isActiveStatus = status === "active" || status === "trialing" || status === "past_due";
  const isActivePlan = isActiveStatus || isPaid;

  const admin = createAdminClient();
  const { error } = await admin.from("billing_customers").upsert(
    {
      organization_id: organizationId,
      payment_gateway: "stripe",
      stripe_customer_id: customer ? (typeof customer === "string" ? customer : customer.id) : null,
      stripe_subscription_id: subscription.id,
      plan:
        isActivePlan
          ? subscription.metadata?.plan === "agency" || fallbackPlan === "agency"
            ? "agency"
            : "pro"
          : "free",
      status,
      current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "organization_id" }
  );
  if (error) throw new Error(`Failed to synchronize subscription: ${error.message}`);
}

/** Module 35 — Persist the checkout payment as a payment transaction row. */
async function recordPayment(
  organizationId: string,
  userId: string,
  session: Stripe.Checkout.Session
): Promise<void> {
  const admin = createAdminClient();
  const paymentIntent = session.payment_intent;
  const providerPaymentId =
    typeof paymentIntent === "string" ? paymentIntent : paymentIntent?.id ?? null;
  const { error } = await admin.from("payments").insert({
    organization_id: organizationId,
    user_id: userId,
    amount: session.amount_total ?? 0,
    currency: (session.currency ?? "usd") as "usd" | "inr",
    status: session.payment_status === "paid" ? "paid" : "refunded",
    gateway: "stripe",
    provider_payment_id: providerPaymentId,
    description: `Subscription (${session.metadata?.plan ?? "plan"})`,
  });
  if (error) throw new Error(`Failed to record payment: ${error.message}`);
}