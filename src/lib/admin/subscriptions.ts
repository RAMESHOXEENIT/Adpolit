import { createAdminClient } from "@/lib/supabase/admin";
import { getStripeSettings, hasStripeSettings } from "@/lib/billing/stripe";

/**
 * Module 33/35 — Platform superadmin subscription management.
 *
 * Lists every workspace subscription (billing_customers joined with the
 * organization and its owner's email) with search + filters, and applies
 * cancel / pause / resume actions in Stripe plus the local database row.
 *
 * SECURITY RULE: every caller MUST have passed requireSuperadmin() first.
 */

export interface AdminSubscriptionRow {
  id: string;
  organizationId: string;
  organizationName: string;
  ownerEmail: string | null;
  plan: "free" | "pro" | "agency";
  status: "trialing" | "active" | "past_due" | "canceled" | "incomplete";
  paused: boolean;
  stripeSubscriptionId: string | null;
  stripeCustomerId: string | null;
  paymentGateway: "stripe" | "razorpay" | "paypal" | "cashfree" | "payu" | null;
  providerSubscriptionId: string | null;
  currency: "usd" | "inr" | null;
  currentPeriodEnd: string | null;
  createdAt: string;
}

export interface SubscriptionListFilters {
  q?: string;
  plan?: string;
  status?: string;
  page: number;
  perPage?: number;
}

type BillingRow = {
  id: string;
  organization_id: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  payment_gateway: "stripe" | "razorpay" | "paypal" | "cashfree" | "payu" | null;
  provider_subscription_id: string | null;
  currency: "usd" | "inr" | null;
  plan: "free" | "pro" | "agency";
  status: "trialing" | "active" | "past_due" | "canceled" | "incomplete";
  paused_at: string | null;
  current_period_end: string | null;
  created_at: string;
};

const PLAN_FILTERS = new Set(["free", "pro", "agency"]);
const STATUS_FILTERS = new Set(["trialing", "active", "past_due", "canceled", "incomplete"]);

/** Escape ilike wildcards in user input. */
function likeTerm(value: string): string {
  return value.replace(/[%_,()]/g, " ").trim();
}

/**
 * Email search: resolve auth users whose email matches, then their
 * organization ids (PostgREST cannot join auth.users directly).
 */
async function orgIdsForEmailSearch(
  admin: ReturnType<typeof createAdminClient>,
  term: string
): Promise<string[]> {
  const needle = term.toLowerCase();
  const matchedUserIds: string[] = [];
  for (let page = 1; page <= 5; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw new Error(`Unable to search users: ${error.message}`);
    for (const user of data.users) {
      if (user.email?.toLowerCase().includes(needle)) matchedUserIds.push(user.id);
    }
    if (data.users.length < 100) break;
  }
  if (matchedUserIds.length === 0) return [];
  const { data: memberships, error } = await admin
    .from("organization_users")
    .select("organization_id")
    .eq("role", "owner")
    .in("user_id", matchedUserIds);
  if (error) throw new Error(`Unable to load workspace owners: ${error.message}`);
  return [...new Set((memberships ?? []).map((row) => row.organization_id))];
}

export async function listSubscriptions(
  filters: SubscriptionListFilters
): Promise<{ rows: AdminSubscriptionRow[]; total: number; page: number; perPage: number }> {
  const admin = createAdminClient();
  const perPage = filters.perPage ?? 20;
  const page = Math.max(1, filters.page);
  const q = (filters.q ?? "").trim();

  let query = admin
    .from("billing_customers")
    .select(
      "id, organization_id, stripe_customer_id, stripe_subscription_id, plan, status, paused_at, current_period_end, created_at, organizations(name)",
      { count: "exact" }
    );

  if (filters.plan && PLAN_FILTERS.has(filters.plan)) query = query.eq("plan", filters.plan);
  if (filters.status && STATUS_FILTERS.has(filters.status)) query = query.eq("status", filters.status);

  if (q) {
    if (q.includes("@")) {
      const orgIds = await orgIdsForEmailSearch(admin, likeTerm(q));
      if (orgIds.length === 0) return { rows: [], total: 0, page, perPage };
      query = query.in("organization_id", orgIds);
    } else {
      const term = likeTerm(q);
      query = query.or(
        `stripe_subscription_id.ilike.%${term}%,stripe_customer_id.ilike.%${term}%,organizations.name.ilike.%${term}%`
      );
    }
  }

  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .range((page - 1) * perPage, page * perPage - 1);
  if (error) {
    // paused_at column may not exist on older databases (migration 0014).
    if (typeof error.message === "string" && error.message.includes("paused_at")) {
      const retryQuery = admin
        .from("billing_customers")
        .select(
          "id, organization_id, stripe_customer_id, stripe_subscription_id, plan, status, current_period_end, created_at, organizations(name)",
          { count: "exact" }
        );
      if (filters.plan && PLAN_FILTERS.has(filters.plan)) retryQuery.eq("plan", filters.plan);
      if (filters.status && STATUS_FILTERS.has(filters.status)) retryQuery.eq("status", filters.status);
      if (q) {
        if (q.includes("@")) {
          const orgIds = await orgIdsForEmailSearch(admin, likeTerm(q));
          if (orgIds.length === 0) return { rows: [], total: 0, page, perPage };
          retryQuery.in("organization_id", orgIds);
        } else {
          const term = likeTerm(q);
          retryQuery.or(`stripe_subscription_id.ilike.%${term}%,stripe_customer_id.ilike.%${term}%,organizations.name.ilike.%${term}%`);
        }
      }
      const { data: retryData, count: retryCount, error: retryError } = await retryQuery
        .order("created_at", { ascending: false })
        .range((page - 1) * perPage, page * perPage - 1);
      if (retryError) throw new Error(`Unable to load subscriptions: ${retryError.message}`);
      const rows = (retryData ?? []) as unknown as Array<BillingRow & { organizations: { name: string } | null; paused_at?: string | null }>;
      const resultRows = rows.map((row) => ({
        id: row.id,
        organizationId: row.organization_id,
        organizationName: row.organizations?.name ?? "",
        ownerEmail: null,
        plan: row.plan,
        status: row.status,
        paused: Boolean(row.paused_at),
        stripeSubscriptionId: row.stripe_subscription_id,
        stripeCustomerId: row.stripe_customer_id,
        paymentGateway: row.payment_gateway,
        providerSubscriptionId: row.provider_subscription_id,
        currency: row.currency,
        currentPeriodEnd: row.current_period_end,
        createdAt: row.created_at,
      }));
      return { rows: resultRows, total: retryCount ?? rows.length, page, perPage };
    }
    throw new Error(`Unable to load subscriptions: ${error.message}`);
  }

  const rows = (data ?? []) as unknown as Array<BillingRow & { organizations: { name: string } | null }>;

  // Optional gateway fields were added later. Fetch them separately so an
  // older database schema or a partially applied migration does not hide every
  // billing row.
  if (rows.length > 0) {
    const optional = await admin
      .from("billing_customers")
      .select("organization_id, payment_gateway, provider_subscription_id, currency")
      .in("organization_id", rows.map((row) => row.organization_id));
    if (!optional.error) {
      const optionalByOrg = new Map(
        ((optional.data ?? []) as unknown as Array<Pick<BillingRow, "organization_id" | "payment_gateway" | "provider_subscription_id" | "currency">>)
          .map((row) => [row.organization_id, row])
      );
      for (const row of rows) {
        const extra = optionalByOrg.get(row.organization_id);
        if (extra) {
          row.payment_gateway = extra.payment_gateway;
          row.provider_subscription_id = extra.provider_subscription_id;
          row.currency = extra.currency;
        }
      }
    }
  }

  // Owner emails for the visible organizations.
  const orgIds = [...new Set(rows.map((row) => row.organization_id))];
  const emailByOrg = new Map<string, string>();
  if (orgIds.length > 0) {
    const { data: owners, error: ownerError } = await admin
      .from("organization_users")
      .select("organization_id, user_id")
      .eq("role", "owner")
      .in("organization_id", orgIds);
    if (ownerError) throw new Error(`Unable to load workspace owners: ${ownerError.message}`);
    await Promise.all(
      (owners ?? []).map(async (owner) => {
        const { data: userData } = await admin.auth.admin.getUserById(owner.user_id);
        if (userData.user?.email) emailByOrg.set(owner.organization_id, userData.user.email);
      })
    );
  }

  return {
    rows: rows.map((row) => ({
      id: row.id,
      organizationId: row.organization_id,
      organizationName: row.organizations?.name ?? "(unknown workspace)",
      ownerEmail: emailByOrg.get(row.organization_id) ?? null,
      plan: row.plan,
      status: row.status,
      paused: Boolean(row.paused_at),
      stripeSubscriptionId: row.stripe_subscription_id,
      stripeCustomerId: row.stripe_customer_id,
      paymentGateway: row.payment_gateway,
      providerSubscriptionId: row.provider_subscription_id,
      currency: row.currency,
      currentPeriodEnd: row.current_period_end,
      createdAt: row.created_at,
    })),
    total: count ?? rows.length,
    page,
    perPage,
  };
}

export type SubscriptionAction = "cancel" | "pause" | "resume";

/**
 * Apply a subscription action: update Stripe (when a real subscription id
 * exists) and the local row. Simulated dev subscriptions (`sim_…`) and rows
 * whose Stripe record is gone are updated locally so admin tooling still works.
 */
export async function manageSubscription(
  organizationId: string,
  action: SubscriptionAction
): Promise<{ syncedWithStripe: boolean }> {
  const admin = createAdminClient();
  // Select paused_at only if the column exists (migration 0014).
  let row: { id: string; plan: string; status: string; paused_at?: string | null; stripe_subscription_id: string | null } | null = null;
  let readError: Error | null = null;
  try {
    const { data, error } = await admin
      .from("billing_customers")
      .select("id, plan, status, paused_at, stripe_subscription_id")
      .eq("organization_id", organizationId)
      .maybeSingle();
    readError = error ?? null;
    row = data ?? null;
  } catch (err) {
    // Column likely missing; retry without paused_at.
    const { data, error } = await admin
      .from("billing_customers")
      .select("id, plan, status, stripe_subscription_id")
      .eq("organization_id", organizationId)
      .maybeSingle();
    readError = error ?? null;
    row = data ? { ...data, paused_at: null } : null;
  }
  if (readError) throw new Error(`Unable to load subscription: ${readError.message}`);
  if (!row) throw new Error("No billing record exists for this workspace.");
  if (action !== "cancel" && row.status !== "active" && row.status !== "trialing") {
    throw new Error(
      `Only active or trialing subscriptions can be ${action === "pause" ? "paused" : "resumed"}.`
    );
  }
  if (action === "cancel" && row.status === "canceled") {
    throw new Error("This subscription is already canceled.");
  }
  if (action === "pause" && row.paused_at) {
    throw new Error("This subscription is already paused.");
  }
  if (action === "resume" && !row.paused_at) {
    throw new Error("This subscription is not paused.");
  }

  const subId = row.stripe_subscription_id?.trim() ?? "";
  const isSimulated = !subId || subId.startsWith("sim_");
  let syncedWithStripe = false;

  if (!isSimulated && (await hasStripeSettings())) {
    const { stripe } = await getStripeSettings();
    try {
      if (action === "cancel") {
        await stripe.subscriptions.cancel(subId);
      } else if (action === "pause") {
        await stripe.subscriptions.update(subId, { pause_collection: { behavior: "void" } });
      } else {
        await stripe.subscriptions.update(subId, { pause_collection: "" });
      }
      syncedWithStripe = true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const missing = /no such subscription|resource_missing/i.test(message);
      if (!missing) throw new Error(`Stripe rejected the ${action}: ${message}`);
      // Stripe no longer knows this subscription — update the local row only.
    }
  }

  const now = new Date().toISOString();
  const patchBase =
    action === "cancel"
      ? {
          plan: "free" as const,
          status: "canceled" as const,
          updated_at: now,
        }
      : action === "pause"
        ? { updated_at: now }
        : { updated_at: now };

  // Include paused_at only if the column exists; older databases may lack it.
  const patch = row.paused_at !== undefined
    ? { ...patchBase, paused_at: action === "cancel" || action === "resume" ? null : now }
    : patchBase;

  let writeError: Error | null = null;
  try {
    const { error } = await admin
      .from("billing_customers")
      .update(patch)
      .eq("organization_id", organizationId);
    writeError = error ?? null;
  } catch (err) {
    // Retry without paused_at if the column is missing.
    const { error } = await admin
      .from("billing_customers")
      .update(patchBase)
      .eq("organization_id", organizationId);
    writeError = error ?? null;
  }
  if (writeError) throw new Error(`Unable to update the subscription: ${writeError.message}`);

  return { syncedWithStripe };
}
