import Stripe from "stripe";

import { getSavedPaymentGateway } from "@/lib/billing/gateways";
import { env } from "@/lib/config/env";
import type { PaidPlanId } from "@/lib/billing/plan-utils";

export { isPaidPlan } from "@/lib/billing/plan-utils";
export type { PaidPlanId } from "@/lib/billing/plan-utils";

/**
 * Module 35 — Billing (Stripe)
 * Free trial, subscription, upgrade, downgrade, cancellation,
 * payment method, invoices.
 */

let stripeClient: Stripe | null = null;

/**
 * Placeholder values from `.env.local` (e.g. `sk_test_placeholder`) are dev
 * stand-ins and must not be treated as configured credentials.
 */
function usableCredential(value: string): string {
  return value && !/placeholder/i.test(value) ? value : "";
}

export function isStripeConfigured(): boolean {
  return Boolean(
    usableCredential(env.stripe.secretKey) && usableCredential(env.stripe.webhookSecret)
  );
}

export function getStripe(): Stripe {
  if (!env.stripe.secretKey) throw new Error("Stripe is not configured: set STRIPE_SECRET_KEY");
  if (!stripeClient) {
    stripeClient = new Stripe(env.stripe.secretKey);
  }
  return stripeClient;
}

export async function getStripeSettings(): Promise<{ stripe: Stripe; webhookSecret: string }> {
  const saved = await getSavedPaymentGateway("stripe");
  const secretKey = usableCredential(
    saved?.enabled ? saved.credentials.secretKey : env.stripe.secretKey
  );
  const webhookSecret = usableCredential(
    saved?.enabled ? saved.credentials.webhookSecret : env.stripe.webhookSecret
  );
  if (!secretKey) {
    throw new Error("Stripe is not configured. Set STRIPE_SECRET_KEY or save enabled Stripe credentials in Platform admin → Plans & pricing.");
  }
  if (!webhookSecret) {
    throw new Error("Stripe webhook signing secret is not configured. Set STRIPE_WEBHOOK_SECRET or save enabled Stripe credentials in Platform admin → Plans & pricing.");
  }
  return { stripe: new Stripe(secretKey), webhookSecret };
}

export async function hasStripeSettings(): Promise<boolean> {
  const saved = await getSavedPaymentGateway("stripe");
  const secretKey = usableCredential(
    saved?.enabled ? saved.credentials.secretKey : env.stripe.secretKey
  );
  const webhookSecret = usableCredential(
    saved?.enabled ? saved.credentials.webhookSecret : env.stripe.webhookSecret
  );
  return Boolean(secretKey && webhookSecret);
}

export async function createCheckoutSession(opts: {
  customerEmail: string;
  organizationId: string;
  userId?: string | null;
  plan: PaidPlanId;
  priceId: string;
  monthlyPriceUsd: number;
  customerId?: string | null;
  successUrl?: string;
  cancelUrl?: string;
  idempotencyKey?: string;
}): Promise<string> {
  const { stripe } = await getStripeSettings();
  const priceId = opts.priceId;
  const price = await stripe.prices.retrieve(priceId);
  if (
    !price.active ||
    price.currency !== "usd" ||
    price.unit_amount !== opts.monthlyPriceUsd * 100 ||
    price.recurring?.interval !== "month" ||
    price.recurring.interval_count !== 1
  ) {
    throw new Error(
      `Stripe price for ${PLAN_CATALOG[opts.plan].name} must be an active USD monthly price of $${opts.monthlyPriceUsd}.`
    );
  }
  const session = await stripe.checkout.sessions.create(
    {
      mode: "subscription",
    ...(opts.customerId ? { customer: opts.customerId } : { customer_email: opts.customerEmail }),
    line_items: [{ price: priceId, quantity: 1 }],
    // Stripe substitutes {CHECKOUT_SESSION_ID}; the confirm route then fetches
    // the session server-side and syncs the subscription — this is what makes
    // checkouts activate on localhost, where the webhook cannot arrive.
    success_url:
      opts.successUrl ??
      `${env.app.url}/api/billing/checkout/confirm?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: opts.cancelUrl ?? `${env.app.url}/settings/billing?status=cancelled`,
    metadata: {
      organization_id: opts.organizationId,
      plan: opts.plan,
      ...(opts.userId ? { user_id: opts.userId } : {}),
    },
    subscription_data: {
      metadata: {
        organization_id: opts.organizationId,
        plan: opts.plan,
        ...(opts.userId ? { user_id: opts.userId } : {}),
      },
    },
    },
    { idempotencyKey: opts.idempotencyKey }
  );
  if (!session.url) throw new Error("Stripe did not return a checkout URL");
  return session.url;
}

export async function createCustomerPortal(customerId: string, returnUrl?: string): Promise<string> {
  const { stripe } = await getStripeSettings();
  const session = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: returnUrl ?? `${env.app.url}/settings/billing`,
  });
  return session.url;
}
export const PLAN_CATALOG = {
  free: {
    name: "Free",
    monthlyPriceUsd: 0,
    limits: { aiTokensPerMonth: 1000, connectedAccounts: 1, reportsPerMonth: 4, dataHistoryDays: 30, visibilityAuditsPerMonth: 5, visibilityAuditAiPerMonth: 3 },
    features: ["1,000 AI tokens per month", "1 connected ad account", "4 reports per month", "30 days of history", "5 visibility audits per month", "3 AI explanations per month"],
  },
  pro: {
    name: "Pro",
    monthlyPriceUsd: 50,
    limits: { aiTokensPerMonth: 20000, connectedAccounts: 5, reportsPerMonth: 60, dataHistoryDays: 730, visibilityAuditsPerMonth: 50, visibilityAuditAiPerMonth: 20 },
    features: ["20,000 AI tokens per month", "5 connected ad accounts", "60 reports per month", "2 years of history", "50 visibility audits per month", "20 AI explanations per month"],
  },
  agency: {
    name: "Agency",
    monthlyPriceUsd: 99,
    limits: { aiTokensPerMonth: 1000000, connectedAccounts: 25, reportsPerMonth: 300, dataHistoryDays: 730, visibilityAuditsPerMonth: 200, visibilityAuditAiPerMonth: 100 },
    features: ["1,000,000 AI tokens per month", "25 connected ad accounts", "300 reports per month", "2 years of history", "200 visibility audits per month", "100 AI explanations per month"],
  },
} as const;

export type PlanId = keyof typeof PLAN_CATALOG;
export const PLAN_LIMITS = {
  free: PLAN_CATALOG.free.limits,
  pro: PLAN_CATALOG.pro.limits,
  agency: PLAN_CATALOG.agency.limits,
} as const;
