import { NextResponse } from "next/server";
import { requireOrg } from "@/lib/auth/guards";
import { activateRazorpaySubscription, verifyRazorpaySignature, getRazorpayCredentials } from "@/lib/billing/razorpay";
import { writeAuditLog } from "@/lib/audit/logger";
import type { PaidPlanId } from "@/lib/billing/stripe";

/**
 * Module 35 — Verify a Razorpay payment and activate the subscription.
 *
 * Called by the client after Razorpay Checkout completes. Verifies the
 * Razorpay signature (HMAC-SHA256) and writes the billing_customers row.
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

  const { razorpay_payment_id, razorpay_order_id, razorpay_signature, plan } =
    body as {
      razorpay_payment_id?: string;
      razorpay_order_id?: string;
      razorpay_signature?: string;
      plan?: unknown;
    };

  if (!razorpay_payment_id || !razorpay_order_id || !razorpay_signature) {
    return NextResponse.json({ error: "Missing Razorpay payment details." }, { status: 400 });
  }

  if (plan !== "pro" && plan !== "agency") {
    return NextResponse.json({ error: "Select a valid paid plan" }, { status: 400 });
  }
  const paidPlan: PaidPlanId = plan;

  try {
    const { keySecret } = await getRazorpayCredentials();
    const valid = verifyRazorpaySignature(
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      keySecret
    );
    if (!valid) {
      return NextResponse.json({ error: "Invalid Razorpay payment signature." }, { status: 400 });
    }

    await activateRazorpaySubscription({
      organizationId,
      plan: paidPlan,
      paymentId: razorpay_payment_id,
      orderId: razorpay_order_id,
    });

    await writeAuditLog({
      organizationId,
      actorUserId: user.id,
      action: "billing.razorpay_subscription_activated",
      entityType: "billing",
      entityId: razorpay_payment_id,
      metadata: { gateway: "razorpay", plan: paidPlan },
    });

    return NextResponse.json({ success: true, plan: paidPlan });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to verify Razorpay payment." },
      { status: 500 }
    );
  }
}
