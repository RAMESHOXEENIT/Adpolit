import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";

import { requireOrg } from "@/lib/auth/guards";
import { createCheckoutSession, type PaidPlanId } from "@/lib/billing/stripe";
import { ensureStripePlanPrice, getPlanPricing, isPlanCheckoutConfigured } from "@/lib/billing/plans";
import { createClient } from "@/lib/supabase/server";

/** Module 35 — start a Stripe Checkout session (owner only). */
export async function POST(request: Request) {
  const { organizationId, user, role } = await requireOrg();
  if (role !== "owner") {
    return NextResponse.json({ error: "Only the owner can manage billing" }, { status: 403 });
  }
  let requestedPlan: unknown;
  try {
    ({ plan: requestedPlan } = await request.json());
  } catch {
    return NextResponse.json({ error: "A paid plan must be selected" }, { status: 400 });
  }
  if (requestedPlan !== "pro" && requestedPlan !== "agency") {
    return NextResponse.json({ error: "Select a valid paid plan" }, { status: 400 });
  }
  const plan: PaidPlanId = requestedPlan;
  if (!(await isPlanCheckoutConfigured(plan))) {
    return NextResponse.json({ error: `Stripe checkout is not configured for the ${plan} plan` }, { status: 503 });
  }

  try {
    const pricing = await getPlanPricing();
    const supabase = await createClient();
    const { data: billing, error: billingError } = await supabase
      .from("billing_customers")
      .select("stripe_customer_id, status")
      .eq("organization_id", organizationId)
      .maybeSingle();
    if (billingError) throw new Error(`Failed to load billing account: ${billingError.message}`);
    if (billing?.status === "active" || billing?.status === "trialing") {
      return NextResponse.json({ error: "This organization already has a subscription. Use billing management instead." }, { status: 409 });
    }

    const stripePriceId = await ensureStripePlanPrice(plan, pricing[plan].monthlyPriceUsd);
    const idempotencyKey = `checkout_${organizationId}_${plan}_${randomBytes(16).toString("hex")}`;
    const url = await createCheckoutSession({
      customerEmail: user.email ?? "",
      organizationId,
      userId: user.id,
      plan,
      priceId: stripePriceId,
      monthlyPriceUsd: pricing[plan].monthlyPriceUsd,
      customerId: billing?.stripe_customer_id,
      idempotencyKey,
    });
    return NextResponse.json({ url });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
