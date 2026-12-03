import { createAdminClient } from "@/lib/supabase/admin";
import { type PlanId } from "@/lib/billing/stripe";
import { getPlanPricing, type EditablePlanLimits } from "@/lib/billing/plans";
import { unstable_cache, revalidateTag } from "next/cache";

/**
 * Module 36 — Usage Management
 * Tracks AI requests, AI tokens, connected accounts, report generation,
 * data history, and enforces plan limits.
 */

export interface UsageSnapshot {
  plan: PlanId;
  aiTokensThisMonth: number;
  connectedAccounts: number;
  reportsThisMonth: number;
  visibilityAuditsThisMonth: number;
  visibilityAuditAiThisMonth: number;
  limits: EditablePlanLimits;
}

export async function recordUsage(opts: {
  organizationId: string;
  metric: "ai_request" | "ai_tokens" | "report_generated" | "sync_run" | "visibility_audit" | "visibility_audit_ai";
  value?: number;
}): Promise<void> {
  const value = opts.value ?? 1;
  if (!Number.isFinite(value) || value < 0) throw new Error("Usage value must be a non-negative number");
  const admin = createAdminClient();
  const { error } = await admin.from("usage_events").insert({
    organization_id: opts.organizationId,
    metric: opts.metric,
    value,
    occurred_at: new Date().toISOString(),
  });
  if (error) throw new Error(`Failed to record ${opts.metric} usage: ${error.message}`);
  revalidateTag("usage");
}

/**
 * Cached usage snapshot — refreshed every 2 minutes per organization.
 * Reduces DB round-trips on dashboard reloads.
 */
const getUsageCached = unstable_cache(
  async (
    organizationId: string,
    planOverride?: PlanId
  ) => {
    const admin = createAdminClient();
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);

    const [{ count: reports, error: reportsError }, { count: connectedAccounts, error: connectionsError }, { count: audits, error: auditsError }] =
      await Promise.all([
        admin
          .from("usage_events")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          .eq("metric", "report_generated")
          .gte("occurred_at", monthStart.toISOString()),
        // OAuth rows awaiting account selection do not consume a plan slot.
        admin
          .from("ad_connections")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          .in("status", ["connected", "expired"])
          .not("provider_account_id", "like", "pending_selection:%"),
        admin
          .from("usage_events")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          .eq("metric", "visibility_audit")
          .gte("occurred_at", monthStart.toISOString()),
      ]);
    if (reportsError) throw new Error(`Failed to load report usage: ${reportsError.message}`);
    if (connectionsError) throw new Error(`Failed to load connected account usage: ${connectionsError.message}`);
    if (auditsError) throw new Error(`Failed to load visibility audit usage: ${auditsError.message}`);

    const [
      { data: billing, error: billingError },
      aiTokensThisMonth,
      visibilityAuditAiThisMonth,
      pricing,
    ] = await Promise.all([
      admin
        .from("billing_customers")
        .select("plan, status, current_period_end")
        .eq("organization_id", organizationId)
        .maybeSingle(),
      sumUsage(admin, organizationId, "ai_tokens", monthStart.toISOString()),
      sumUsage(admin, organizationId, "visibility_audit_ai", monthStart.toISOString()),
      getPlanPricing(),
    ]);
    if (billingError) throw new Error(`Failed to load billing plan: ${billingError.message}`);
    const storedPlan: PlanId =
      billing?.plan === "agency" ? "agency" : billing?.plan === "pro" ? "pro" : "free";
    const periodEnd = billing?.current_period_end
      ? new Date(billing.current_period_end).getTime()
      : null;
    const periodIsActive =
      periodEnd === null || (Number.isFinite(periodEnd) && periodEnd > Date.now());
    const statusAllowsPaidPlan =
      !billing?.status ||
      billing.status === "active" ||
      billing.status === "trialing" ||
      billing.status === "past_due" ||
      billing.status === "incomplete";
    const billingPlan: PlanId =
      storedPlan !== "free" && periodIsActive && statusAllowsPaidPlan ? storedPlan : "free";
    const plan = planOverride ?? billingPlan;

    return {
      plan,
      aiTokensThisMonth,
      connectedAccounts: connectedAccounts ?? 0,
      reportsThisMonth: reports ?? 0,
      visibilityAuditsThisMonth: audits ?? 0,
      visibilityAuditAiThisMonth,
      limits: pricing[plan].limits,
    };
  },
  ["usage"],
  { revalidate: 60, tags: ["usage"] },
);

export async function getUsage(organizationId: string, planOverride?: PlanId): Promise<UsageSnapshot> {
  return getUsageCached(organizationId, planOverride);
}

export async function countVisibilityAuditsSince(
  organizationId: string,
  since: string,
): Promise<number> {
  const admin = createAdminClient();
  const { count, error } = await admin
    .from("usage_events")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId)
    .eq("metric", "visibility_audit")
    .gte("occurred_at", since);
  if (error) throw new Error(`Failed to load visibility audit usage: ${error.message}`);
  return count ?? 0;
}

export async function getPlanHistoryStartDate(organizationId: string): Promise<string> {
  const usage = await getUsage(organizationId);
  const earliest = new Date();
  earliest.setUTCHours(0, 0, 0, 0);
  earliest.setUTCDate(earliest.getUTCDate() - usage.limits.dataHistoryDays + 1);
  return earliest.toISOString().slice(0, 10);
}

async function sumUsage(
  admin: ReturnType<typeof createAdminClient>,
  organizationId: string,
  metric: string,
  since: string
): Promise<number> {
  const pageSize = 1000;
  let offset = 0;
  let total = 0;
  while (true) {
    const { data, error } = await admin
      .from("usage_events")
      .select("value")
      .eq("organization_id", organizationId)
      .eq("metric", metric)
      .gte("occurred_at", since)
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw new Error(`Failed to load ${metric} usage: ${error.message}`);
    for (const row of data ?? []) total += Number(row.value) || 0;
    if (!data || data.length < pageSize) return total;
    offset += pageSize;
  }
}

export function wouldExceedLimit(snapshot: UsageSnapshot, metric: "aiTokens" | "connectedAccounts" | "reports" | "visibilityAudits" | "visibilityAuditAi"): boolean {
  switch (metric) {
    case "aiTokens":
      return snapshot.aiTokensThisMonth >= snapshot.limits.aiTokensPerMonth;
    case "connectedAccounts":
      return snapshot.connectedAccounts >= snapshot.limits.connectedAccounts;
    case "reports":
      return snapshot.reportsThisMonth >= snapshot.limits.reportsPerMonth;
    case "visibilityAudits":
      return snapshot.visibilityAuditsThisMonth >= snapshot.limits.visibilityAuditsPerMonth;
    case "visibilityAuditAi":
      return snapshot.visibilityAuditAiThisMonth >= snapshot.limits.visibilityAuditAiPerMonth;
  }
}
