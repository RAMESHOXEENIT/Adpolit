/**
 * Module 35 — Razorpay checkout support.
 *
 * Razorpay does not have a hosted checkout page like Stripe Checkout.
 * Instead, the flow is:
 *
 * 1. Server creates a Razorpay Order (POST /v1/orders) with the plan amount.
 * 2. Server returns order details (order_id, key_id, amount, currency) to the client.
 * 3. Client uses Razorpay Checkout SDK to complete payment.
 * 4. Client calls POST /api/billing/verify-razorpay with payment_id, order_id, signature.
 * 5. Server verifies the Razorpay signature and activates the subscription.
 *
 * All credential handling is server-side; the Razorpay key_id is returned to the
 * client only (it is safe to expose — key_secret never leaves the server).
 */

import { decrypt } from "@/lib/security/credentials";
import { env } from "@/lib/config/env";
import { PLAN_CATALOG, type PaidPlanId } from "@/lib/billing/stripe";
import { getPlanPricing } from "@/lib/billing/plans";
import { createAdminClient } from "@/lib/supabase/admin";
import crypto from "crypto";

const RAZORPAY_API_BASE = "https://api.razorpay.com/v1";

function razorpayAuth(keyId: string, keySecret: string): string {
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
}

export interface RazorpayCredentials {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
}

export async function getRazorpayCredentials(): Promise<RazorpayCredentials> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("platform_payment_gateways")
    .select("credentials_encrypted, enabled, environment")
    .eq("gateway", "razorpay")
    .maybeSingle();
  if (error || !data) {
    throw new Error("Razorpay credentials are not configured.");
  }
  if (!data.enabled) {
    throw new Error("Razorpay is not enabled for checkout.");
  }
  let credentials: Record<string, string>;
  try {
    credentials = JSON.parse(decrypt(data.credentials_encrypted)) as Record<string, string>;
  } catch {
    throw new Error("Razorpay credentials could not be read.");
  }
  return {
    keyId: credentials.keyId ?? "",
    keySecret: credentials.keySecret ?? "",
    webhookSecret: credentials.webhookSecret ?? "",
  };
}

/** Create a Razorpay order for a subscription plan. */
export async function createRazorpayOrder(opts: {
  organizationId: string;
  plan: PaidPlanId;
  customerEmail: string;
}): Promise<{
  orderId: string;
  keyId: string;
  amount: number; // in paise (smallest currency unit)
  currency: string;
  receipt: string;
}> {
  const { keyId, keySecret } = await getRazorpayCredentials();
  const catalog = await getPlanPricing();
  const amountInr = Math.round(catalog[opts.plan].monthlyPriceUsd * 83); // approximate USD→INR conversion
  const receipt = `rzp_${opts.organizationId}_${opts.plan}_${Date.now()}`;

  const response = await fetch(`${RAZORPAY_API_BASE}/orders`, {
    method: "POST",
    headers: {
      Authorization: razorpayAuth(keyId, keySecret),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: amountInr * 100, // Razorpay amount is in paise
      currency: "INR",
      receipt,
      notes: {
        organization_id: opts.organizationId,
        plan: opts.plan,
        customer_email: opts.customerEmail,
      },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(
      `Razorpay order creation failed (${response.status}): ${errorText}`
    );
  }

  const order = await response.json();
  return {
    orderId: order.id,
    keyId,
    amount: amountInr * 100,
    currency: "INR",
    receipt,
  };
}

/** Verify a Razorpay payment signature. */
export function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  signature: string,
  keySecret: string
): boolean {
  const hmac = crypto.createHmac("sha256", keySecret);
  hmac.update(`${orderId}|${paymentId}`);
  const digest = hmac.digest("hex");
  return digest === signature;
}

/** Activate a subscription after successful Razorpay payment. */
export async function activateRazorpaySubscription(opts: {
  organizationId: string;
  plan: PaidPlanId;
  paymentId: string;
  orderId: string;
}): Promise<void> {
  const admin = createAdminClient();
  const now = new Date();
  const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();

  const { error } = await admin.from("billing_customers").upsert(
    {
      organization_id: opts.organizationId,
      plan: opts.plan,
      status: "active",
      payment_gateway: "razorpay",
      provider_subscription_id: opts.paymentId,
      currency: "inr",
      current_period_end: periodEnd,
      updated_at: now.toISOString(),
    },
    { onConflict: "organization_id" }
  );
  if (error) throw new Error(`Failed to activate Razorpay subscription: ${error.message}`);
}
