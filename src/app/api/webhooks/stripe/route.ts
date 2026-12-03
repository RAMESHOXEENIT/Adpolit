import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { revalidateTag } from "next/cache";

import { env } from "@/lib/config/env";
import { getStripeSettings, PLAN_CATALOG, type PaidPlanId } from "@/lib/billing/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit/logger";
import { notify } from "@/lib/notifications/service";
import { withMonitoring } from "@/lib/monitoring";

/**
 * Module 35 — Stripe webhooks.
 * Handles: checkout.completed, invoice.payment_failed,
 * customer.subscription.updated / deleted.
 */
export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing signature" }, { status: 400 });

  let event: Stripe.Event;
  let stripe: Stripe;
  let body: string;
  try {
    const settings = await getStripeSettings();
    stripe = settings.stripe;
    body = await request.text();
    event = stripe.webhooks.constructEvent(body, signature, settings.webhookSecret);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status = message.includes("not configured") ? 503 : 400;
    return NextResponse.json({ error: `Unable to verify Stripe webhook: ${message}` }, { status });
  }

  try {
    await withMonitoring("stripe.webhook", async () => {
      const admin = createAdminClient();

      switch (event.type) {
        case "checkout.session.completed": {
          const session = event.data.object as Stripe.Checkout.Session;
          const organizationId = session.metadata?.organization_id;
          if (organizationId && session.subscription) {
            const subscription = await stripe.subscriptions.retrieve(String(session.subscription));
            await saveSubscription(admin, organizationId, session.customer, subscription, session.payment_status);
            // Record the payment transaction even if the customer never returns to the confirm page.
            await recordWebhookPayment(admin, organizationId, session);
            revalidateTag("usage");
            await writeAuditLog({
              organizationId,
              actorUserId: null,
              action: "billing.subscription_synced",
              entityType: "billing",
              entityId: String(session.subscription),
              metadata: { status: subscription.status, payment_status: session.payment_status },
            });
            // Send subscription activated email to the workspace owner.
            await sendSubscriptionEventEmail(admin, organizationId, "subscription_activated", {
              plan: subscription.metadata?.plan === "agency" ? "agency" : "pro",
              amount: Math.round(
                subscription.items.data[0]?.price.unit_amount ?? 0
              ),
              currency: subscription.items.data[0]?.price.currency ?? "usd",
            });
          }
          break;
        }
        case "invoice.payment_failed": {
          const invoice = event.data.object as Stripe.Invoice;
          const subscriptionId = invoice.subscription;
          if (subscriptionId) {
            const { error } = await admin
              .from("billing_customers")
              .update({ status: "past_due" })
              .eq("stripe_subscription_id", String(subscriptionId));
            if (error) throw new Error(`Failed to mark subscription past due: ${error.message}`);
            revalidateTag("usage");
            // Look up the organization and send a past-due email.
            const { data: billing } = await admin
              .from("billing_customers")
              .select("organization_id, plan")
              .eq("stripe_subscription_id", String(subscriptionId))
              .maybeSingle();
            if (billing?.organization_id) {
              await sendSubscriptionEventEmail(
                admin,
                billing.organization_id,
                "subscription_past_due",
                { plan: billing.plan ?? "pro", amount: 0, currency: "usd" }
              );
            }
          }
          break;
        }
        case "customer.subscription.created":
        case "customer.subscription.updated":
        case "customer.subscription.paused":
        case "customer.subscription.resumed": {
          const subscription = event.data.object as Stripe.Subscription;
          let organizationId = subscription.metadata.organization_id;
          if (!organizationId) {
            const { data, error } = await admin
              .from("billing_customers")
              .select("organization_id")
              .eq("stripe_subscription_id", subscription.id)
              .maybeSingle();
            if (error) throw new Error(`Failed to locate subscription organization: ${error.message}`);
            organizationId = data?.organization_id ?? "";
          }
          if (organizationId) {
            await saveSubscription(admin, organizationId, subscription.customer, subscription);
            revalidateTag("usage");
            if (subscription.status === "active" || subscription.status === "trialing") {
              await sendSubscriptionEventEmail(admin, organizationId, "subscription_activated", {
                plan: subscription.metadata?.plan === "agency" ? "agency" : "pro",
                amount: Math.round(
                  subscription.items.data[0]?.price.unit_amount ?? 0
                ),
                currency: subscription.items.data[0]?.price.currency ?? "usd",
              });
            }
          }
          break;
        }
        case "customer.subscription.deleted": {
          const sub = event.data.object as Stripe.Subscription;
          const organizationId = sub.metadata.organization_id;
          if (organizationId) {
            await saveSubscription(admin, organizationId, sub.customer, sub);
            revalidateTag("usage");
            await sendSubscriptionEventEmail(admin, organizationId, "subscription_canceled", {
              plan: "free",
              amount: 0,
              currency: "usd",
            });
          } else {
            const { error } = await admin
              .from("billing_customers")
              .update({ status: "canceled", plan: "free", current_period_end: new Date(sub.current_period_end * 1000).toISOString() })
              .eq("stripe_subscription_id", sub.id);
            if (error) throw new Error(`Failed to cancel subscription: ${error.message}`);
            revalidateTag("usage");
          }
          break;
        }
        default:
          break;
      }
    });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}

/**
 * Resolve the plan from a Stripe price ID by looking up the stored price in
 * platform_plan_prices. Falls back to checkout metadata, then to "pro".
 */
async function resolvePlanFromPrice(
  admin: ReturnType<typeof createAdminClient>,
  stripePriceId: string | null,
  fallbackPlan: PaidPlanId
): Promise<PaidPlanId> {
  if (!stripePriceId) return fallbackPlan;
  const { data, error } = await admin
    .from("platform_plan_prices")
    .select("plan")
    .eq("stripe_price_id", stripePriceId)
    .maybeSingle();
  if (error || !data) return fallbackPlan;
  return (data.plan === "agency" ? "agency" : "pro") as PaidPlanId;
}

async function saveSubscription(
  admin: ReturnType<typeof createAdminClient>,
  organizationId: string,
  customer: string | Stripe.Customer | Stripe.DeletedCustomer | null,
  subscription: Stripe.Subscription,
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

  // Resolve plan: prefer stored Stripe price mapping, then checkout metadata, then default to pro.
  const firstPriceId =
    subscription.items.data[0]?.price.id ?? null;
  const planFromPrice = await resolvePlanFromPrice(admin, firstPriceId, "pro");
  const paidPlan =
    subscription.metadata.plan === "agency" || planFromPrice === "agency"
      ? "agency"
      : "pro";

  const { error } = await admin.from("billing_customers").upsert(
    {
      organization_id: organizationId,
      payment_gateway: "stripe",
      stripe_customer_id: customer ? (typeof customer === "string" ? customer : customer.id) : null,
      stripe_subscription_id: subscription.id,
      plan: isActivePlan ? paidPlan : "free",
      status,
      current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
    },
    { onConflict: "organization_id" }
  );
  if (error) throw new Error(`Failed to synchronize Stripe subscription: ${error.message}`);
}

/** Record a payment transaction from a Stripe checkout session. */
async function recordWebhookPayment(
  admin: ReturnType<typeof createAdminClient>,
  organizationId: string,
  session: Stripe.Checkout.Session
): Promise<void> {
  // Avoid duplicate rows if both the confirm route and webhook fire for the same session.
  const paymentIntent = session.payment_intent;
  const providerPaymentId =
    typeof paymentIntent === "string"
      ? paymentIntent
      : paymentIntent?.id ?? null;
  const existing = await admin
    .from("payments")
    .select("id")
    .eq("provider_payment_id", providerPaymentId ?? "")
    .maybeSingle();
  if (existing?.data?.id) return;

  // Look up the user who owns the subscription metadata, if present.
  let userId: string | null = null;
  if (session.metadata?.user_id) {
    userId = session.metadata.user_id;
  } else {
    const { data: billing } = await admin
      .from("billing_customers")
      .select("stripe_customer_id")
      .eq("organization_id", organizationId)
      .maybeSingle();
    // Fall back to the first owner of the organization.
    const { data: members } = await admin
      .from("organization_users")
      .select("user_id")
      .eq("organization_id", organizationId)
      .eq("role", "owner")
      .maybeSingle();
    userId = members?.user_id ?? null;
  }

  const { error } = await admin.from("payments").insert({
    organization_id: organizationId,
    user_id: userId ?? "00000000-0000-0000-0000-000000000000",
    amount: session.amount_total ?? 0,
    currency: (session.currency ?? "usd") as "usd" | "inr",
    status: session.payment_status === "paid" ? "paid" : "refunded",
    gateway: "stripe",
    provider_payment_id: providerPaymentId,
    description: `Subscription (${session.metadata?.plan ?? "plan"})`,
  });
  if (error) throw new Error(`Failed to record payment: ${error.message}`);
}

/**
 * Look up the workspace owner's email and send a subscription event email.
 */
async function sendSubscriptionEventEmail(
  admin: ReturnType<typeof createAdminClient>,
  organizationId: string,
  type: "subscription_activated" | "subscription_payment_failed" | "subscription_canceled" | "subscription_past_due",
  templateData: { plan?: string; amount?: number; currency?: string }
): Promise<void> {
  try {
    // Find the workspace owner.
    const { data: members } = await admin
      .from("organization_users")
      .select("user_id")
      .eq("organization_id", organizationId)
      .eq("role", "owner")
      .maybeSingle();
    if (!members?.user_id) return;

    // Look up the owner's email via Supabase Auth admin API.
    const { data: userData, error: userError } = await admin.auth.admin.getUserById(
      members.user_id
    );
    if (userError || !userData.user) return;

    const email = userData.user.email;
    if (!email) return;

    // Look up the organization name.
    const { data: org } = await admin
      .from("organizations")
      .select("name")
      .eq("id", organizationId)
      .maybeSingle();
    const organizationName = org?.name ?? "Your Workspace";

    await notify({
      organizationId,
      type: type as any,
      title: `Subscription ${type.replace("subscription_", "").replace("_", " ")}`,
      body: `Your subscription event: ${type}`,
      emailTo: email,
      templateData: {
        ...templateData,
        organizationName,
      },
    });
  } catch (err) {
    // Email failures should not break the webhook — Stripe will retry.
    console.error("[webhook] Failed to send subscription email:", err);
  }
}

