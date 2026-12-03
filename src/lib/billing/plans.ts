import type Stripe from "stripe";

import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/config/env";
import { unstable_cache, revalidateTag } from "next/cache";
import {
  getStripeSettings,
  hasStripeSettings,
  PLAN_CATALOG,
  type PaidPlanId,
  type PlanId,
} from "@/lib/billing/stripe";

export interface PlanPricing {
  id: PlanId;
  name: string;
  monthlyPriceUsd: number;
  stripePriceId: string | null;
  limits: EditablePlanLimits;
  features: readonly string[];
}

export interface EditablePlanLimits {
  aiTokensPerMonth: number;
  connectedAccounts: number;
  reportsPerMonth: number;
  dataHistoryDays: number;
  visibilityAuditsPerMonth: number;
  visibilityAuditAiPerMonth: number;
}

type StoredPlanConfiguration = EditablePlanLimits & {
  plan: PlanId;
};

export type PlanPricingCatalog = Record<PlanId, PlanPricing> & {
  storageAvailable: boolean;
};

type StoredPlanPrice = {
  plan: PaidPlanId;
  monthly_price_usd: number;
  stripe_price_id: string | null;
};

/**
 * A usable Stripe price reference looks like `price_...`. Development
 * placeholders such as `price_placeholder` are treated as "not configured" so
 * checkout provisions a real price instead of asking Stripe for a nonexistent
 * one.
 */
export function isUsablePriceId(value: string | null | undefined): boolean {
  const id = value?.trim() ?? "";
  return /^price_[A-Za-z0-9_-]+$/.test(id) && !/placeholder/i.test(id);
}

function environmentPriceId(plan: PaidPlanId): string | null {
  const id = plan === "pro" ? env.stripe.priceIdPro : env.stripe.priceIdAgency;
  return id || null;
}

/** Prefers the stored price id, then the env reference, ignoring placeholders. */
function resolvePriceId(storedId: string | null | undefined, plan: PaidPlanId): string | null {
  const stored = storedId?.trim() ?? "";
  if (isUsablePriceId(stored)) return stored;
  const fromEnv = environmentPriceId(plan)?.trim() ?? "";
  return isUsablePriceId(fromEnv) ? fromEnv : null;
}

/** Stripe reports placeholder/deleted price references as missing resources. */
function isMissingPriceReference(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const candidate = error as { code?: string; message?: string };
  return (
    candidate.code === "resource_missing" ||
    (typeof candidate.message === "string" && /no such price/i.test(candidate.message))
  );
}

const getPlanPricingCached = unstable_cache(
  async (): Promise<PlanPricingCatalog> => {
    const admin = createAdminClient();
    const [{ data, error }, initialLimits] = await Promise.all([
      admin
        .from("platform_plan_prices")
        .select("plan, monthly_price_usd, stripe_price_id"),
      admin
        .from("platform_plan_configuration")
        .select("plan, ai_tokens_per_month, connected_accounts, reports_per_month, data_history_days, visibility_audits_per_month, visibility_audit_ai_per_month"),
    ]);
    let limitData = initialLimits.data as Array<{
      plan: PlanId;
      ai_tokens_per_month: number;
      connected_accounts: number;
      reports_per_month: number;
      data_history_days: number;
      visibility_audits_per_month?: number;
      visibility_audit_ai_per_month?: number;
    }> | null;
    let limitError = initialLimits.error;
    let limitStorageAvailable = !limitError;

    if (limitError?.code === "PGRST204") {
      const fallback = await admin
        .from("platform_plan_configuration")
        .select("plan, ai_tokens_per_month, connected_accounts, reports_per_month, data_history_days");
      limitData = (fallback.data as typeof limitData) ?? null;
      limitError = fallback.error;
      limitStorageAvailable = false;
    }
    if (error && error.code !== "PGRST205") {
      throw new Error(`Unable to load plan prices: ${error.message}`);
    }
    if (error) {
      console.warn(
        "Platform plan pricing is using defaults because the platform_plan_prices table is missing. Apply Supabase migration 0012.",
      );
    }
    if (limitError) {
      console.warn(
        "Platform plan limits are using defaults because the platform_plan_configuration table is missing. Apply Supabase migration 0017.",
      );
    } else if (!limitStorageAvailable) {
      console.warn(
        "Visibility plan limit columns are missing. Apply Supabase migration 0018.",
      );
    }

    const stored = new Map(
      ((data ?? []) as StoredPlanPrice[]).map((row) => [row.plan, row]),
    );
    const configuredLimits = new Map(
      ((limitData ?? []) as Array<{
        plan: PlanId;
        ai_tokens_per_month: number;
        connected_accounts: number;
        reports_per_month: number;
        data_history_days: number;
        visibility_audits_per_month?: number;
        visibility_audit_ai_per_month?: number;
      }>).map((row) => [
        row.plan,
        {
          aiTokensPerMonth: row.ai_tokens_per_month,
          connectedAccounts: row.connected_accounts,
          reportsPerMonth: row.reports_per_month,
          dataHistoryDays: row.data_history_days,
          visibilityAuditsPerMonth:
            row.visibility_audits_per_month ?? PLAN_CATALOG[row.plan].limits.visibilityAuditsPerMonth,
          visibilityAuditAiPerMonth:
            row.visibility_audit_ai_per_month ?? PLAN_CATALOG[row.plan].limits.visibilityAuditAiPerMonth,
        } satisfies EditablePlanLimits,
      ]),
    );

    const resolveLimits = (plan: PlanId): EditablePlanLimits =>
      configuredLimits.get(plan) ?? PLAN_CATALOG[plan].limits;
    const resolveFeatures = (plan: PlanId, limits: EditablePlanLimits): readonly string[] => {
      if (plan === "free") {
        return [
          `${limits.aiTokensPerMonth.toLocaleString()} AI tokens per month`,
          `${limits.connectedAccounts} connected ad account${limits.connectedAccounts === 1 ? "" : "s"}`,
          `${limits.reportsPerMonth} reports per month`,
          `${limits.dataHistoryDays} days of history`,
          `${limits.visibilityAuditsPerMonth} visibility audits per month`,
          `${limits.visibilityAuditAiPerMonth} AI explanations per month`,
        ];
      }
      return [
        `${limits.aiTokensPerMonth.toLocaleString()} AI tokens per month`,
        `${limits.connectedAccounts} connected ad accounts`,
        `${limits.reportsPerMonth} reports per month`,
        `${limits.dataHistoryDays === 730 ? "2 years" : `${limits.dataHistoryDays} days`} of history`,
        `${limits.visibilityAuditsPerMonth} visibility audits per month`,
        `${limits.visibilityAuditAiPerMonth} AI explanations per month`,
      ];
    };
    const freeLimits = resolveLimits("free");
    const proLimits = resolveLimits("pro");
    const agencyLimits = resolveLimits("agency");

    return {
      storageAvailable: !error && limitStorageAvailable,
      free: {
        id: "free",
        name: PLAN_CATALOG.free.name,
        monthlyPriceUsd: 0,
        stripePriceId: null,
        limits: freeLimits,
        features: resolveFeatures("free", freeLimits),
      },
      pro: {
        id: "pro",
        name: PLAN_CATALOG.pro.name,
        monthlyPriceUsd: stored.get("pro")?.monthly_price_usd ?? PLAN_CATALOG.pro.monthlyPriceUsd,
        stripePriceId: resolvePriceId(stored.get("pro")?.stripe_price_id, "pro"),
        limits: proLimits,
        features: resolveFeatures("pro", proLimits),
      },
      agency: {
        id: "agency",
        name: PLAN_CATALOG.agency.name,
        monthlyPriceUsd: stored.get("agency")?.monthly_price_usd ?? PLAN_CATALOG.agency.monthlyPriceUsd,
        stripePriceId: resolvePriceId(stored.get("agency")?.stripe_price_id, "agency"),
        limits: agencyLimits,
        features: resolveFeatures("agency", agencyLimits),
      },
    }
  },
  ["plan-pricing"],
  { revalidate: 300, tags: ["plan-pricing"] }
);

export async function getPlanPricing(): Promise<PlanPricingCatalog> {
  return getPlanPricingCached();
}



export async function isPlanCheckoutConfigured(plan: PaidPlanId): Promise<boolean> {
  if (!(await hasStripeSettings())) return false;
  const pricing = await getPlanPricing();
  return pricing[plan].monthlyPriceUsd > 0;
}

/** Saves the canonical amount; payment-provider price objects are provisioned separately. */
export async function updatePlanPrice(plan: PaidPlanId, monthlyPriceUsd: number): Promise<void> {
  if (!Number.isSafeInteger(monthlyPriceUsd) || monthlyPriceUsd < 1 || monthlyPriceUsd > 100000) {
    throw new Error("Plan price must be a whole USD amount between $1 and $100,000.");
  }

  const admin = createAdminClient();
  const { data: currentRow, error: readError } = await admin
    .from("platform_plan_prices")
    .select("stripe_price_id")
    .eq("plan", plan)
    .maybeSingle();
  if (readError) throw new Error(`Unable to load the current plan price: ${readError.message}`);

  const { error: saveError } = await admin.from("platform_plan_prices").upsert(
    {
      plan,
      monthly_price_usd: monthlyPriceUsd,
      // Never persist placeholder env values (e.g. `price_placeholder`).
      stripe_price_id: resolvePriceId(currentRow?.stripe_price_id, plan),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "plan" }
  );
  if (saveError?.code === "PGRST205") {
    throw new Error("Apply Supabase migration 0012_platform_plan_prices.sql before saving prices.");
  }
  if (saveError) throw new Error(`Unable to save plan price: ${saveError.message}`);
  revalidateTag("plan-pricing");
}

export async function updatePlanConfiguration(
  plan: PlanId,
  limits: EditablePlanLimits
): Promise<void> {
  if (
    !Number.isSafeInteger(limits.aiTokensPerMonth) ||
    limits.aiTokensPerMonth < 0 ||
    limits.aiTokensPerMonth > 1_000_000_000
  ) {
    throw new Error("AI tokens must be a whole number from 0 to 1 billion.");
  }
  if (
    !Number.isSafeInteger(limits.connectedAccounts) ||
    limits.connectedAccounts < 0 ||
    limits.connectedAccounts > 10000
  ) {
    throw new Error("Connected accounts must be a whole number from 0 to 10,000.");
  }
  if (
    !Number.isSafeInteger(limits.reportsPerMonth) ||
    limits.reportsPerMonth < 0 ||
    limits.reportsPerMonth > 100000
  ) {
    throw new Error("Reports per month must be a whole number from 0 to 100,000.");
  }
  if (
    !Number.isSafeInteger(limits.dataHistoryDays) ||
    limits.dataHistoryDays < 1 ||
    limits.dataHistoryDays > 3650
  ) {
    throw new Error("Data history must be from 1 to 3,650 days.");
  }
  if (
    !Number.isSafeInteger(limits.visibilityAuditsPerMonth) ||
    limits.visibilityAuditsPerMonth < 0 ||
    limits.visibilityAuditsPerMonth > 100000
  ) {
    throw new Error("Visibility audits must be a whole number from 0 to 100,000.");
  }
  if (
    !Number.isSafeInteger(limits.visibilityAuditAiPerMonth) ||
    limits.visibilityAuditAiPerMonth < 0 ||
    limits.visibilityAuditAiPerMonth > 100000
  ) {
    throw new Error("AI explanations must be a whole number from 0 to 100,000.");
  }

  const admin = createAdminClient();
  const { error } = await admin.from("platform_plan_configuration").upsert(
    {
      plan,
      ai_tokens_per_month: limits.aiTokensPerMonth,
      connected_accounts: limits.connectedAccounts,
      reports_per_month: limits.reportsPerMonth,
      data_history_days: limits.dataHistoryDays,
      visibility_audits_per_month: limits.visibilityAuditsPerMonth,
      visibility_audit_ai_per_month: limits.visibilityAuditAiPerMonth,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "plan" }
  );
  if (error?.code === "PGRST205") {
    throw new Error("Apply Supabase migration 0017_platform_plan_configuration.sql before saving plan limits.");
  }
  if (error?.code === "PGRST204") {
    throw new Error("Apply Supabase migration 0019_platform_visibility_plan_limits.sql before saving visibility plan limits.");
  }
  if (error) throw new Error(`Unable to save plan limits: ${error.message}`);
  revalidateTag("plan-pricing");
  revalidateTag("usage");
}

/** Creates a recurring Stripe price only when checkout needs one for the saved amount. */
export async function ensureStripePlanPrice(
  plan: PaidPlanId,
  monthlyPriceUsd: number
): Promise<string> {
  const admin = createAdminClient();
  const { data: currentRow, error: readError } = await admin
    .from("platform_plan_prices")
    .select("monthly_price_usd, stripe_price_id")
    .eq("plan", plan)
    .maybeSingle();
  if (readError && readError.code !== "PGRST205") {
    throw new Error(`Unable to load the current plan price: ${readError.message}`);
  }

  const currentPriceId = resolvePriceId(currentRow?.stripe_price_id, plan);
  const { stripe } = await getStripeSettings();
  let productId: string | null = null;
  if (currentPriceId) {
    let currentPrice: Stripe.Price | null = null;
    try {
      currentPrice = await stripe.prices.retrieve(currentPriceId);
    } catch (err) {
      // Placeholder or stale price references (e.g. `price_placeholder` from
      // .env.local) are not configured — fall through and provision a new price.
      if (!isMissingPriceReference(err)) throw err;
    }
    if (currentPrice) {
      if (
        currentPrice.active &&
        currentPrice.currency === "usd" &&
        currentPrice.unit_amount === monthlyPriceUsd * 100 &&
        currentPrice.recurring?.interval === "month" &&
        currentPrice.recurring.interval_count === 1
      ) {
        return currentPrice.id;
      }
      if (currentPrice.currency !== "usd" || currentPrice.recurring?.interval !== "month") {
        throw new Error("The existing Stripe price must be USD and billed monthly before it can be replaced.");
      }
      if (typeof currentPrice.product === "string") {
        productId = currentPrice.product;
      } else if (!currentPrice.product.deleted) {
        productId = currentPrice.product.id;
      }
    }
  }

  if (!productId) {
    const product = await stripe.products.create({
      name: PLAN_CATALOG[plan].name,
      description: `${PLAN_CATALOG[plan].name} monthly subscription`,
      metadata: { adpilot_plan: plan },
    });
    productId = product.id;
  }

  const newPrice = await stripe.prices.create({
    product: productId,
    currency: "usd",
    unit_amount: monthlyPriceUsd * 100,
    recurring: { interval: "month" },
    metadata: { adpilot_plan: plan },
  });

  const priceReference = {
    stripe_price_id: newPrice.id,
    updated_at: new Date().toISOString(),
  };
  const saveResult = currentRow
    ? await admin.from("platform_plan_prices").update(priceReference).eq("plan", plan)
    : readError?.code === "PGRST205"
      ? { error: null }
      : await admin
          .from("platform_plan_prices")
          .insert({ plan, monthly_price_usd: monthlyPriceUsd, ...priceReference });
  const saveError = saveResult.error;
  if (saveError) {
    throw new Error(
      `Stripe created recurring price ${newPrice.id}, but saving its reference failed: ${saveError.message}. Retry checkout.`
    );
  }
  return newPrice.id;
}




