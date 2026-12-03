import { NextResponse } from "next/server";
import { requireOrg } from "@/lib/auth/guards";
import { createCheckoutSession, type PaidPlanId } from "@/lib/billing/stripe";
import { ensureStripePlanPrice, getPlanPricing, isPlanCheckoutConfigured } from "@/lib/billing/plans";
import { getPaymentGatewayCredentials } from "@/lib/billing/gateways";
import { createClient } from "@/lib/supabase/server";
import { createRazorpayOrder } from "@/lib/billing/razorpay";

/**
 * Module 35 — start a checkout session for a specific payment gateway.
 * Stripe uses hosted Checkout; Razorpay uses server-created orders with client-side SDK.
 */
export async function POST(request: Request) {
  const { organizationId, user, role } = await requireOrg();
  if (role !== "owner") {
    return NextResponse.json({ error: "Only the owner can manage billing" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const { plan, gateway } = body as { plan?: unknown; gateway?: unknown };

  if (plan !== "pro" && plan !== "agency") {
    return NextResponse.json({ error: "Select a valid paid plan" }, { status: 400 });
  }
  const paidPlan: PaidPlanId = plan;

  if (
    typeof gateway !== "string" ||
    !["stripe", "razorpay", "paypal", "cashfree", "payu"].includes(gateway)
  ) {
    return NextResponse.json({ error: "Invalid payment gateway." }, { status: 400 });
  }

  // Verify the selected gateway is enabled for checkout.
  const gatewayType = gateway as import("@/lib/billing/gateways").PaymentGateway;
  try {
    await getPaymentGatewayCredentials(gatewayType);
  } catch {
    return NextResponse.json({ error: `${gateway} is not enabled for checkout.` }, { status: 503 });
  }

  if (gateway === "stripe") {
    if (!(await isPlanCheckoutConfigured(paidPlan))) {
      return NextResponse.json({ error: `Stripe checkout is not configured for the ${paidPlan} plan` }, { status: 503 });
    }

    try {
      const pricing = await getPlanPricing();
      const supabase = await createClient();
      const { data: billing, error: billingError } = await supabase
        .from("billing_customers")
        .select("stripe_customer_id, status, current_period_end")
        .eq("organization_id", organizationId)
        .maybeSingle();
      if (billingError) throw new Error(`Failed to load billing account: ${billingError.message}`);
      const currentPeriodEnd = billing?.current_period_end
        ? new Date(billing.current_period_end).getTime()
        : null;
      const subscriptionNotExpired =
        currentPeriodEnd === null ||
        !Number.isFinite(currentPeriodEnd) ||
        currentPeriodEnd > Date.now();
      if (
        (billing?.status === "active" || billing?.status === "trialing") &&
        subscriptionNotExpired
      ) {
        return NextResponse.json({ error: "This organization already has a subscription. Use billing management instead." }, { status: 409 });
      }

      const stripePriceId = await ensureStripePlanPrice(paidPlan, pricing[paidPlan].monthlyPriceUsd);
      const url = await createCheckoutSession({
        customerEmail: user.email ?? "",
        organizationId,
        userId: user.id,
        plan: paidPlan,
        priceId: stripePriceId,
        monthlyPriceUsd: pricing[paidPlan].monthlyPriceUsd,
        customerId: billing?.stripe_customer_id,
      });
      return NextResponse.json({ url, gateway });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : String(err) },
        { status: 500 }
      );
    }
  }

  if (gateway === "razorpay") {
    try {
      const order = await createRazorpayOrder({
        organizationId,
        plan: paidPlan,
        customerEmail: user.email ?? "",
      });
      return NextResponse.json({ order, gateway });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : String(err) },
        { status: 500 }
      );
    }
  }

  return NextResponse.json(
    { error: `${gateway.charAt(0).toUpperCase() + gateway.slice(1)} checkout is not yet available.` },
    { status: 501 }
  );
}