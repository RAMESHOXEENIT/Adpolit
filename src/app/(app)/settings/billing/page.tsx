import Link from "next/link";
import { requireOrg } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUsage } from "@/lib/usage/tracker";
import { listOrganizationPayments } from "@/lib/billing/payments";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FEATURES } from "@/lib/config/features";
import { hasStripeSettings, isPaidPlan } from "@/lib/billing/stripe";
import { getPlanPricing, isPlanCheckoutConfigured } from "@/lib/billing/plans";
import { ManageBillingButton } from "@/components/billing/portal-button";
import { SubscriptionActions } from "@/components/billing/subscription-actions";
import { env } from "@/lib/config/env";
import { Check, CreditCard, DollarSign, Sparkles } from "lucide-react";

/** Module 35/36 — Settings → Billing & usage. */
export default async function BillingSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  const { organizationId, role } = await requireOrg();
  const [usage, params, pricing] = await Promise.all([
    getUsage(organizationId),
    searchParams,
    getPlanPricing(),
  ]);
  const requestedPlan = params.plan ?? null;
  const selectedPlan = isPaidPlan(requestedPlan) ? requestedPlan : null;
  const stripeConfigured = await hasStripeSettings();
  const checkoutConfigured = Object.fromEntries(
    await Promise.all(
      (["pro", "agency"] as const).map(async (planId) => [
        planId,
        await isPlanCheckoutConfigured(planId),
      ])
    )
  ) as Record<"pro" | "agency", boolean>;
  const stripeCheckoutAvailable = Object.values(checkoutConfigured).some(Boolean);

  // Total amount the workspace has spent on the platform (paid payments only).
  const orgPayments = await listOrganizationPayments(organizationId).catch(() => []);
  const totalSpent = orgPayments
    .filter((p) => p.status === "paid")
    .reduce((sum, p) => sum + p.amount, 0);

  // Fetch the billing customer row to read subscription status & paused state.
  const admin = createAdminClient();
  let billingRow: { plan?: string | null; status?: string | null; paused_at?: string | null; current_period_end?: string | null; payment_gateway?: string | null; stripe_customer_id?: string | null } | null = null;
  try {
    const { data } = await admin
      .from("billing_customers")
      .select("plan, status, paused_at, current_period_end, payment_gateway, stripe_customer_id")
      .eq("organization_id", organizationId)
      .maybeSingle();
    billingRow = data ?? null;
  } catch (err) {
    // paused_at column may not exist yet on older databases.
    // Run migration supabase/migrations/0014_billing_paused_at.sql to add it.
    console.warn("Billing query failed (missing column?):", err instanceof Error ? err.message : err);
  }
  const periodEnd = billingRow?.current_period_end
    ? new Date(billingRow.current_period_end).getTime()
    : null;
  const subscriptionStatus =
    periodEnd !== null && Number.isFinite(periodEnd) && periodEnd <= Date.now()
      ? "expired"
      : billingRow?.status ?? null;
  const isPaused = Boolean(billingRow?.paused_at);
  const paymentGateway =
    billingRow?.payment_gateway ??
    (billingRow?.stripe_customer_id?.startsWith("cus_") ? "stripe" : null);
  const isStripeSubscription = paymentGateway === "stripe";
  const canManagePaymentMethod =
    isStripeSubscription &&
    isPaidPlan(usage.plan) &&
    role === "owner" &&
    stripeConfigured &&
    Boolean(billingRow?.stripe_customer_id);
  const paymentGatewayName =
    paymentGateway === "stripe"
      ? "Stripe"
      : paymentGateway === "razorpay"
        ? "Razorpay"
        : paymentGateway === "paypal"
          ? "PayPal"
          : paymentGateway === "cashfree"
            ? "Cashfree"
            : paymentGateway === "payu"
              ? "PayU"
              : "Payment gateway";

  return (
    <div className="mx-auto grid max-w-6xl gap-7">
      <section className="relative overflow-hidden rounded-3xl border border-sky-200/70 bg-brand-gradient p-6 text-white shadow-xl shadow-sky-600/10 sm:p-8 dark:border-sky-500/30">
        <div className="pointer-events-none absolute -right-10 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white/90">
              <Sparkles className="h-3.5 w-3.5" />
              Workspace subscription
            </div>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Plans that grow with you</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-white/75">
              Compare workspace limits and choose the plan that fits your advertising operation.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start rounded-2xl border border-white/20 bg-white/10 px-4 py-3 sm:self-auto">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
              <CreditCard className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[11px] text-white/70">Current plan</p>
              <div className="flex items-center gap-2">
                <p className="font-semibold capitalize">{usage.plan}</p>
                <Badge
                  variant={
                    subscriptionStatus === "active"
                      ? "default"
                      : subscriptionStatus === "canceled"
                        ? "destructive"
                        : subscriptionStatus === "past_due"
                          ? "outline"
                          : "secondary"
                  }
                  className="text-xs capitalize"
                >
                  {subscriptionStatus ?? "—"}
                </Badge>
              </div>
              {isPaused && (
                <p className="text-[10px] text-white/70 mt-1">Billing paused</p>
              )}
            </div>
            {canManagePaymentMethod && (
              <div className="flex items-center gap-2">
                <SubscriptionActions
                  organizationId={organizationId}
                  status={subscriptionStatus ?? "free"}
                  paused={isPaused}
                />
                <ManageBillingButton
                  className="hidden sm:flex"
                />
              </div>
            )}
          </div>
        </div>
      </section>

      <Card className="overflow-hidden rounded-3xl border-slate-200/80 bg-white/85 shadow-sm dark:border-slate-800 dark:bg-slate-900/80">
        <CardHeader className="border-b border-slate-100 bg-slate-50/70 p-5 dark:border-slate-800 dark:bg-slate-950/40 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              <DollarSign className="h-5 w-5" />
            </span>
            <div>
              <CardTitle className="text-lg">Total spent on platform</CardTitle>
              <CardDescription>Lifetime amount paid across all subscription payments.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] text-muted-foreground uppercase tracking-wider">Lifetime spent</p>
              <div className="flex items-baseline gap-1">
                <span className="text-3xl font-bold tracking-tight">
                  {totalSpent === 0 ? "$0" : `$${(totalSpent / 100).toFixed(2)}`}
                </span>
                <span className="ml-1 text-xs text-muted-foreground">USD</span>
              </div>
              {orgPayments.length > 0 && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {orgPayments.length} payment{orgPayments.length !== 1 ? "s" : ""} recorded
                </p>
              )}
            </div>
            <Link
              href="/settings/payments"
              className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-sm font-medium transition-colors hover:border-primary/40 hover:text-primary"
            >
              View history <span aria-hidden="true">→</span>
            </Link>
          </div>
        </CardContent>
      </Card>

      {isPaidPlan(usage.plan) && role === "owner" && (
        <Card className="overflow-hidden rounded-3xl border-slate-200/80 bg-white/85 shadow-sm dark:border-slate-800 dark:bg-slate-900/80">
          <CardHeader className="border-b border-slate-100 bg-slate-50/70 p-5 dark:border-slate-800 dark:bg-slate-950/40 sm:p-6">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
                <CreditCard className="h-5 w-5" />
              </span>
              <div>
                <CardTitle className="text-lg">Payment method</CardTitle>
                <CardDescription>Update your card or billing information securely.</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div>
              <p className="text-sm font-medium">
                {paymentGateway === "stripe" ? "Stripe card" : `${paymentGatewayName} payment`}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {paymentGateway === "stripe"
                  ? "Card numbers are never stored on this dashboard."
                  : paymentGateway === "razorpay"
                    ? "Razorpay manages your card and payment details. A card cannot be updated here."
                    : "This payment gateway does not provide card updates through this dashboard."}
              </p>
            </div>
            {canManagePaymentMethod ? (
              <ManageBillingButton
                label="Update card details"
                className="w-full rounded-xl border border-sky-300 bg-sky-50 px-5 text-sky-700 shadow-sm hover:bg-sky-100 sm:w-auto dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300 dark:hover:bg-sky-950/70"
              />
            ) : (
              <p className="text-xs text-muted-foreground">
                {paymentGateway === "stripe"
                  ? "Secure card management is temporarily unavailable."
                  : `Manage or replace this payment through ${paymentGatewayName}.`}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <section>
        <div className="mb-4 flex items-end justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-700 dark:text-sky-300">Plans</p>
            <h3 className="mt-1 text-xl font-bold tracking-tight">Choose your workspace plan</h3>
          </div>
          {stripeCheckoutAvailable && (
            <p className="hidden text-xs text-muted-foreground sm:block">
              Secure payments powered by Stripe
            </p>
          )}
        </div>
        <div className="grid items-stretch gap-5 md:grid-cols-3">
        {(["free", "pro", "agency"] as const).map((planId) => {
          const plan = pricing[planId];
          const current = usage.plan === planId;
          const planRank = { free: 0, pro: 1, agency: 2 } as const;
          const canUpgradeToPlan = planRank[planId] > planRank[usage.plan];
          const canStartCheckout = usage.plan === "free" && checkoutConfigured[planId as "pro" | "agency"];
          const canUpgradeThroughStripe =
            usage.plan === "pro" && planId === "agency" && canManagePaymentMethod;
          const highlighted = planId === "pro";
          return (
            <Card
              key={planId}
              className={`relative flex flex-col overflow-hidden rounded-3xl transition-all hover:-translate-y-1 hover:shadow-xl ${
                current
                  ? "border-sky-300 bg-white shadow-lg shadow-sky-600/10 dark:border-sky-500/50 dark:bg-slate-900"
                  : highlighted
                    ? "border-slate-200/80 bg-white/90 shadow-sm dark:border-slate-800 dark:bg-slate-900/80"
                    : "border-slate-200/80 bg-white/75 shadow-sm dark:border-slate-800 dark:bg-slate-900/70"
              } ${selectedPlan === planId ? "ring-2 ring-sky-500 ring-offset-2 ring-offset-background" : ""}`}
            >
              {highlighted && (
                <div className="bg-brand-gradient px-4 py-1.5 text-center text-[11px] font-semibold uppercase tracking-[0.16em] text-white">
                  Most popular
                </div>
              )}
              <CardHeader className="p-5 pb-3 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-lg">{plan.name}</CardTitle>
                  {current && <Badge className="rounded-full bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-200">Current plan</Badge>}
                </div>
                <CardDescription className="mt-2">
                  <span className="text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
                    {plan.monthlyPriceUsd === 0 ? "Free" : `$${plan.monthlyPriceUsd}`}
                  </span>
                  {plan.monthlyPriceUsd > 0 && <span className="ml-1">USD / month</span>}
                  {plan.monthlyPriceUsd === 0 && <span className="ml-1">forever</span>}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col p-5 pt-2 sm:p-6 sm:pt-2">
                <ul className="flex-1 space-y-3 text-sm text-slate-600 dark:text-slate-300">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                        <Check className="h-3 w-3" />
                      </span>
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                {canUpgradeToPlan &&
                  role === "owner" &&
                  FEATURES.billing &&
                  (canStartCheckout || canUpgradeThroughStripe) && (
                  <div className="mt-6 flex items-center gap-3">
                    {canUpgradeThroughStripe ? (
                      <ManageBillingButton
                        label={`Upgrade to Agency ($${plan.monthlyPriceUsd}/mo)`}
                        className="w-full bg-brand-gradient text-white shadow-md hover:shadow-lg"
                      />
                    ) : (
                      <Button
                        asChild
                        className="w-full bg-brand-gradient text-white shadow-md hover:shadow-lg"
                      >
                        <Link href={`/checkout?plan=${planId}`}>
                          Upgrade to {planId === "agency" ? `Agency ($${plan.monthlyPriceUsd}/mo)` : `Pro ($${plan.monthlyPriceUsd}/mo)`}
                        </Link>
                      </Button>
                    )}
                  </div>
                )}
                {planId !== "free" &&
                  canUpgradeToPlan &&
                  role === "owner" &&
                  FEATURES.billing &&
                  (usage.plan === "free" ? !checkoutConfigured[planId] : !canUpgradeThroughStripe) && (
                    <p className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-center text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
                      {usage.plan === "free"
                        ? "Secure checkout is temporarily unavailable."
                        : "Plan upgrades are available through your current payment provider."}
                    </p>
                  )}
              </CardContent>
            </Card>
          );
        })}
        </div>
      </section>

      <Card className="overflow-hidden rounded-3xl border-slate-200/80 bg-white/85 shadow-sm dark:border-slate-800 dark:bg-slate-900/80">
        <CardHeader className="border-b border-slate-100 bg-slate-50/70 p-5 dark:border-slate-800 dark:bg-slate-950/40 sm:p-6">
          <CardTitle className="text-lg">Usage this month</CardTitle>
          <CardDescription>Usage limits are enforced automatically for your current plan.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 p-5 sm:grid-cols-2 sm:p-6">
          <UsageRow label="AI tokens" value={usage.aiTokensThisMonth} limit={usage.limits.aiTokensPerMonth} />
          <UsageRow label="Connected accounts" value={usage.connectedAccounts} limit={usage.limits.connectedAccounts} />
          <UsageRow label="Reports" value={usage.reportsThisMonth} limit={usage.limits.reportsPerMonth} />
          <UsageRow label="Visibility audits" value={usage.visibilityAuditsThisMonth} limit={usage.limits.visibilityAuditsPerMonth} />
          <UsageRow label="AI explanations" value={usage.visibilityAuditAiThisMonth} limit={usage.limits.visibilityAuditAiPerMonth} />
          <UsageRow label="Data history (days)" value={usage.limits.dataHistoryDays} />
        </CardContent>
      </Card>
    </div>
  );
}

function UsageRow({ label, value, limit }: { label: string; value: number; limit?: number }) {
  if (limit === undefined) {
    return (
      <div className="flex justify-between">
        <span>{label}</span>
        <span className="text-muted-foreground">{value.toLocaleString()}</span>
      </div>
    );
  }
  const pct = Math.min(100, Math.round((value / Math.max(1, limit)) * 100));
  return (
    <div className="rounded-2xl border border-slate-200/70 bg-slate-50/75 p-4 dark:border-slate-800 dark:bg-slate-950/40">
      <div className="flex justify-between gap-3 text-sm">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums text-muted-foreground">
          {value} / {limit}
        </span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div
          className={`h-full rounded-full transition-all ${pct >= 90 ? "bg-amber-500" : "bg-brand-gradient"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
