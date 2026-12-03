import { NextResponse } from "next/server";

import { requireOrg } from "@/lib/auth/guards";
import { writeAuditLog } from "@/lib/audit/logger";
import { env } from "@/lib/config/env";
import { getPlanPricing } from "@/lib/billing/plans";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Module 35 — Development-only subscription simulator.
 *
 * Writes the same `billing_customers` row that the Stripe webhook would
 * create after a successful checkout, so plan changes can be tested locally
 * (Settings → Billing, plan limits, admin dashboard) without a publicly
 * reachable webhook URL or a tunnel. Blocked outside development.
 */

const SIM_PLANS = ["pro", "agency"] as const;
const PERIOD_DAYS = 30;

export async function POST(request: Request) {
  if (env.isProd) {
    return NextResponse.json({ error: "Not available in production." }, { status: 404 });
  }
  const { user, organizationId, role } = await requireOrg();
  if (role !== "owner") {
    return NextResponse.json({ error: "Only the workspace owner can change the plan." }, { status: 403 });
  }

  let body: { plan?: unknown };
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const plan = body.plan;
  if (plan !== "free" && !SIM_PLANS.includes(plan as (typeof SIM_PLANS)[number])) {
    return NextResponse.json({ error: "Choose pro, agency, or free." }, { status: 400 });
  }

  const admin = createAdminClient();
  const now = new Date();
  const periodEnd = new Date(now.getTime() + PERIOD_DAYS * 24 * 60 * 60 * 1000).toISOString();

  const paid = plan !== "free";
  const row: {
    organization_id: string;
    plan: "free" | "pro" | "agency";
    status: "active" | "canceled";
    current_period_end: string;
    updated_at: string;
    stripe_customer_id?: string;
    stripe_subscription_id?: string;
  } = {
    organization_id: organizationId,
    plan: (paid ? plan : "free") as "free" | "pro" | "agency",
    status: paid ? "active" : "canceled",
    current_period_end: periodEnd,
    updated_at: now.toISOString(),
    ...(paid
      ? {
          stripe_customer_id: `sim_customer_${organizationId.slice(0, 8)}`,
          stripe_subscription_id: `sim_subscription_${now.getTime()}`,
        }
      : {}),
  };

  const { error } = await admin
    .from("billing_customers")
    .upsert(row, { onConflict: "organization_id" });
  if (error) {
    console.error("Unable to simulate subscription", error);
    return NextResponse.json({ error: `Unable to save the simulated plan: ${error.message}` }, { status: 500 });
  }

  if (paid) {
    const pricing = await getPlanPricing();
    const planPrice = pricing[row.plan]?.monthlyPriceUsd ?? 0;
    await admin.from("payments").insert({
      organization_id: organizationId,
      user_id: user.id,
      amount: planPrice * 100,
      currency: "usd",
      status: "paid",
      gateway: "stripe",
      provider_payment_id: row.stripe_subscription_id ?? null,
      description: `Simulated subscription (${row.plan})`,
    });
  }

  await writeAuditLog({
    organizationId,
    actorUserId: user.id,
    action: "billing.simulated_plan",
    entityType: "billing",
    entityId: row.organization_id,
    metadata: { plan: row.plan, status: row.status, simulated: true },
  });

  return NextResponse.json({ success: true, plan: row.plan, status: row.status });
}