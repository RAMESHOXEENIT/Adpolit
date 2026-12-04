import { createAdminClient } from "@/lib/supabase/admin";
import { getStripeSettings, hasStripeSettings, type PlanId } from "@/lib/billing/stripe";
import { getPlanPricing } from "@/lib/billing/plans";
import { getUsage } from "@/lib/usage/tracker";

/**
 * Platform Superadmin service (Module 33 extension).
 *
 * Cross-organization read access via the service-role client.
 * SECURITY RULE: every caller MUST have passed requireSuperadmin() first —
 * these helpers bypass RLS by design and must never be reachable otherwise.
 */

export interface PlatformOverview {
  totalUsers: number;
  verifiedUsers: number;
  totalOrganizations: number;
  connectedAccounts: number;
  totalCampaigns: number;
  openRecommendations: number;
  aiMessages: number;
  auditEvents: number;
  recentUsers: AdminUserSummary[];
}

export interface SubscriptionFinancialOverview {
  activeSubscriptions: number;
  trialingSubscriptions: number;
  pastDueSubscriptions: number;
  monthlyRecurringRevenue: Array<{ currency: string; amount: number }>;
  stripeConfigured: boolean;
  unpricedSubscriptions: number;
}

export interface AdminUserSummary {
  id: string;
  email: string;
  created_at: string;
  last_sign_in_at: string | null;
  email_confirmed_at: string | null;
  banned: boolean;
  superadmin: boolean;
  plan: PlanId;
}

export interface AdminUserDetail extends AdminUserSummary {
  phone: string | null;
  app_metadata: Record<string, unknown>;
  user_metadata: Record<string, unknown>;
  memberships: Array<{
    organization_id: string;
    role: string;
    organization_name: string;
    joined_at: string;
  }>;
}

function toSummary(u: {
  id: string;
  email?: string;
  created_at: string;
  last_sign_in_at?: string | null;
  email_confirmed_at?: string | null;
  banned?: boolean;
  app_metadata?: Record<string, unknown>;
}, plan: PlanId = "free"): AdminUserSummary {
  return {
    id: u.id,
    email: u.email ?? "(no email)",
    created_at: u.created_at,
    last_sign_in_at: u.last_sign_in_at ?? null,
    email_confirmed_at: u.email_confirmed_at ?? null,
    banned: Boolean(u.banned),
    superadmin: u.app_metadata?.platform_role === "superadmin",
    plan,
  };
}

async function count(
  admin: ReturnType<typeof createAdminClient>,
  table: string
): Promise<number> {
  const { count: result, error } = await admin
    .from(table)
    .select("id", { count: "exact", head: true });
  if (error) throw new Error(`Unable to count ${table}: ${error.message}`);
  return result ?? 0;
}

async function countWhere(
  admin: ReturnType<typeof createAdminClient>,
  table: string,
  column: string,
  value: string
): Promise<number> {
  const { count: result, error } = await admin
    .from(table)
    .select("id", { count: "exact", head: true })
    .eq(column, value);
  if (error) throw new Error(`Unable to count ${table}: ${error.message}`);
  return result ?? 0;
}

/** listUsers returns a union type; normalize the shape we rely on. */
type ListUsersData = { users: Array<Record<string, unknown>>; total?: number } | null;

export async function getPlatformOverview(excludeUserId?: string): Promise<PlatformOverview> {
  const admin = createAdminClient();
  const [usersRes, orgs, connected, campaigns, recs, aiMessages, audit] = await Promise.all([
    admin.auth.admin.listUsers({ page: 1, perPage: excludeUserId ? 11 : 10 }),
    count(admin, "organizations"),
    countWhere(admin, "ad_connections", "status", "connected"),
    count(admin, "campaigns"),
    countWhere(admin, "recommendations", "status", "open"),
    count(admin, "ai_messages"),
    count(admin, "audit_logs"),
  ]);

  const data = usersRes.data as ListUsersData;
  const users = ((data?.users ?? []) as Parameters<typeof toSummary>[0][])
    .filter((user) => user.id !== excludeUserId)
    .slice(0, 10);
  const total = data?.total ?? users.length;

  let verified = 0;
  for (const u of users) {
    if (u.email_confirmed_at) verified++;
  }
  const plans = await getPlansForUserIds(admin, users.map((u) => u.id));

  return {
    totalUsers: total,
    verifiedUsers: verified,
    totalOrganizations: orgs,
    connectedAccounts: connected,
    totalCampaigns: campaigns,
    openRecommendations: recs,
    aiMessages,
    auditEvents: audit,
    recentUsers: users.map((u) => toSummary(u, plans.get(u.id) ?? "free")),
  };
}

/** Billing summary for the platform dashboard. Call only after requireSuperadmin(). */
export async function getSubscriptionFinancialOverview(): Promise<SubscriptionFinancialOverview> {
  const admin = createAdminClient();
  const [activeResult, trialingResult, pastDueResult, stripeConfigured, pricing] = await Promise.all([
    admin
      .from("billing_customers")
      .select("stripe_subscription_id, plan", { count: "exact" })
      .neq("plan", "free")
      .eq("status", "active"),
    admin
      .from("billing_customers")
      .select("stripe_subscription_id, plan", { count: "exact" })
      .neq("plan", "free")
      .eq("status", "trialing"),
    admin
      .from("billing_customers")
      .select("id", { count: "exact", head: true })
      .neq("plan", "free")
      .eq("status", "past_due"),
    hasStripeSettings(),
    getPlanPricing(),
  ]);
  for (const [label, result] of [
    ["active", activeResult],
    ["trialing", trialingResult],
    ["past-due", pastDueResult],
  ] as const) {
    if (result.error) throw new Error(`Unable to load ${label} subscription records: ${result.error.message}`);
  }
  const activeSubscriptions = activeResult.count ?? 0;
  const trialingSubscriptions = trialingResult.count ?? 0;
  const pastDueSubscriptions = pastDueResult.count ?? 0;
  const activeRows = activeResult.data ?? [];
  const trialingRows = trialingResult.data ?? [];
  if (!stripeConfigured) {
    return {
      activeSubscriptions,
      trialingSubscriptions,
      pastDueSubscriptions,
      monthlyRecurringRevenue: [],
      stripeConfigured,
      unpricedSubscriptions: 0,
    };
  }

  type SubscriptionRow = { stripe_subscription_id: string | null; plan: string };
  const subscriptionRows: Array<SubscriptionRow & { dbStatus: "active" | "trialing" }> = [
    ...(activeRows as SubscriptionRow[]).map((row) => ({ ...row, dbStatus: "active" as const })),
    ...(trialingRows as SubscriptionRow[]).map((row) => ({ ...row, dbStatus: "trialing" as const })),
  ];
  const trackedIds = new Set(
    subscriptionRows
      .map((row) => row.stripe_subscription_id)
      .filter((id): id is string => Boolean(id))
  );

  const { stripe } = await getStripeSettings();
  const recurringRevenue = new Map<string, number>();
  /** Rows with a known issue Stripe reported (canceled, metered, …). */
  const unpricedStripeIds = new Set<string>();
  /** Subscriptions Stripe returned successfully (any status). */
  const stripeKnownIds = new Set<string>();
  /** Subscriptions whose revenue was taken from Stripe line items. */
  const pricedFromStripeIds = new Set<string>();

  const ids = [...trackedIds];
  for (let offset = 0; offset < ids.length; offset += 10) {
    const subscriptions = await Promise.all(
      ids.slice(offset, offset + 10).map(async (id) => {
        try {
          return await stripe.subscriptions.retrieve(id);
        } catch (error) {
          // Unknown to Stripe (simulated dev subscription, deleted record) —
          // the plan-price fallback below will price these rows.
          console.error(`Unable to retrieve Stripe subscription ${id}`, error);
          return null;
        }
      })
    );
    for (const subscription of subscriptions) {
      if (!subscription) continue;
      stripeKnownIds.add(subscription.id);
      if (subscription.status !== "active" && subscription.status !== "trialing") {
        unpricedStripeIds.add(subscription.id);
        continue;
      }
      if (subscription.status !== "active") continue;

      for (const item of subscription.items.data) {
        const recurring = item.price.recurring;
        const unitAmount = item.price.unit_amount_decimal
          ? Number(item.price.unit_amount_decimal)
          : item.price.unit_amount;
        if (
          !recurring ||
          unitAmount === null ||
          !Number.isFinite(unitAmount) ||
          recurring.usage_type === "metered"
        ) {
          unpricedStripeIds.add(subscription.id);
          continue;
        }

        const intervalMonths =
          recurring.interval === "year"
            ? 12
            : recurring.interval === "month"
              ? 1
              : recurring.interval === "week"
                ? 12 / 52
                : 12 / 365;
        const monthlyAmount =
          (unitAmount * (item.quantity ?? 1)) /
          (intervalMonths * recurring.interval_count * 100);
        recurringRevenue.set(
          item.price.currency,
          (recurringRevenue.get(item.price.currency) ?? 0) + monthlyAmount
        );
        pricedFromStripeIds.add(subscription.id);
      }
    }
  }

  // Rows Stripe could not price: fall back to the platform's configured plan
  // price (Plans & pricing) so simulated/dev subscriptions and records Stripe
  // no longer knows still report meaningful recurring revenue.
  let unpricedCount = 0;
  for (const row of subscriptionRows) {
    const id = row.stripe_subscription_id;
    if (id && pricedFromStripeIds.has(id)) continue;
    if (id && stripeKnownIds.has(id)) {
      // Stripe is the source of truth: trialing rows are not revenue yet, and
      // active rows without a usable fixed recurring price stay flagged.
      if (row.dbStatus === "active" && unpricedStripeIds.has(id)) unpricedCount += 1;
      continue;
    }
    const planPriceUsd =
      row.plan === "agency"
        ? pricing.agency.monthlyPriceUsd
        : row.plan === "pro"
          ? pricing.pro.monthlyPriceUsd
          : 0;
    if (planPriceUsd > 0) {
      if (row.dbStatus === "active") {
        recurringRevenue.set("usd", (recurringRevenue.get("usd") ?? 0) + planPriceUsd);
      }
      continue;
    }
    unpricedCount += 1;
  }

  return {
    activeSubscriptions,
    trialingSubscriptions,
    pastDueSubscriptions,
    monthlyRecurringRevenue: [...recurringRevenue].map(([currency, amount]) => ({ currency, amount })),
    stripeConfigured,
    unpricedSubscriptions: unpricedCount,
  };
}

function normalizePlan(value: unknown): PlanId {
  return value === "pro" || value === "agency" ? value : "free";
}

function highestPlan(plans: unknown[]): PlanId {
  if (plans.some((plan) => plan === "agency")) return "agency";
  if (plans.some((plan) => plan === "pro")) return "pro";
  return "free";
}

async function getPlanForOrganizationIds(
  admin: ReturnType<typeof createAdminClient>,
  organizationIds: string[]
): Promise<PlanId> {
  if (organizationIds.length === 0) return "free";

  const { data, error } = await admin
    .from("billing_customers")
    .select("plan")
    .in("organization_id", organizationIds);
  if (error) throw new Error(`Unable to load user plan: ${error.message}`);

  return highestPlan(((data ?? []) as Array<{ plan: unknown }>).map((row) => row.plan));
}

async function getPlansForUserIds(
  admin: ReturnType<typeof createAdminClient>,
  userIds: string[]
): Promise<Map<string, PlanId>> {
  const plans = new Map<string, PlanId>();
  if (userIds.length === 0) return plans;

  const { data: memberships, error } = await admin
    .from("organization_users")
    .select("user_id, organization_id")
    .in("user_id", userIds);
  if (error) throw new Error(`Unable to load user memberships: ${error.message}`);

  const userOrganizations = new Map<string, string[]>();
  const organizationIds = new Set<string>();
  for (const membership of (memberships ?? []) as Array<{ user_id: string; organization_id: string }>) {
    const ids = userOrganizations.get(membership.user_id) ?? [];
    ids.push(membership.organization_id);
    userOrganizations.set(membership.user_id, ids);
    organizationIds.add(membership.organization_id);
  }

  const organizationPlans = new Map<string, PlanId>();
  if (organizationIds.size > 0) {
    const { data: billingRows, error: billingError } = await admin
      .from("billing_customers")
      .select("organization_id, plan")
      .in("organization_id", [...organizationIds]);
    if (billingError) throw new Error(`Unable to load user plans: ${billingError.message}`);

    for (const row of (billingRows ?? []) as Array<{ organization_id: string; plan: unknown }>) {
      organizationPlans.set(row.organization_id, normalizePlan(row.plan));
    }
  }

  for (const userId of userIds) {
    const orgIds = userOrganizations.get(userId) ?? [];
    plans.set(userId, highestPlan(orgIds.map((orgId) => organizationPlans.get(orgId) ?? "free")));
  }
  return plans;
}

export async function listAllUsers(opts: {
  page: number;
  perPage?: number;
  search?: string;
  excludeUserId?: string;
}): Promise<{ users: AdminUserSummary[]; total: number; page: number; perPage: number }> {
  const admin = createAdminClient();
  const perPage = opts.perPage ?? 20;

  const res = await admin.auth.admin.listUsers({ page: opts.page, perPage });
  const data = res.data as { users: Array<Record<string, unknown>>; total?: number } | null;
  const authTotal = data?.total;
  const authPageUsers = data?.users ?? [];
  let users = ((data?.users ?? []) as Parameters<typeof toSummary>[0][]).map((u) => toSummary(u));
  const plans = await getPlansForUserIds(admin, users.map((u) => u.id));
  users = users.map((u) => ({ ...u, plan: plans.get(u.id) ?? "free" }));

  // Exclude the currently logged-in user from the list.
  if (opts.excludeUserId) {
    users = users.filter((u) => u.id !== opts.excludeUserId);
  }

  // Basic email search on the current page (listUsers has no server-side filter).
  if (opts.search) {
    const needle = opts.search.toLowerCase();
    users = users.filter((u) => u.email.toLowerCase().includes(needle));
  }

  const total =
    authTotal === undefined
      ? Math.max(
          0,
          authPageUsers.length -
            (opts.excludeUserId && authPageUsers.some((user) => user.id === opts.excludeUserId)
              ? 1
              : 0)
        )
      : Math.max(0, authTotal - (opts.excludeUserId ? 1 : 0));

  return {
    users,
    total,
    page: opts.page,
    perPage,
  };
}

export async function getUserDetail(userId: string): Promise<AdminUserDetail | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error || !data.user) return null;

  const u = data.user;
  const { data: memberships } = await admin
    .from("organization_users")
    .select("organization_id, role, created_at, organizations(name)")
    .eq("user_id", userId);
  const organizationIds = ((memberships ?? []) as any[]).map((m) => m.organization_id);
  const plan = await getPlanForOrganizationIds(admin, organizationIds);

  return {
    ...toSummary(u, plan),
    phone: u.phone ?? null,
    app_metadata: (u.app_metadata ?? {}) as Record<string, unknown>,
    user_metadata: (u.user_metadata ?? {}) as Record<string, unknown>,
    memberships: ((memberships ?? []) as any[]).map((m) => ({
      organization_id: m.organization_id,
      role: m.role,
      organization_name: m.organizations?.name ?? "(unnamed)",
      joined_at: m.created_at,
    })),
  };
}

