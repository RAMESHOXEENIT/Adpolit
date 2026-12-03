import type { PeriodPreset } from "@/lib/analytics/periods";
import { PLAN_CATALOG, type PlanId } from "@/lib/billing/stripe";

/**
 * Module 35 — Plan entitlements (Free / Pro / Agency).
 *
 * Every plan-gated screen resolves its restrictions through this module so the
 * dashboard (and future pages) apply the same rules:
 *
 * | Capability                  | Free            | Pro        | Agency     |
 * |-----------------------------|-----------------|------------|------------|
 * | Date ranges                 | 7/14/30 (90d locked) | +90 days | +90 days |
 * | Period comparison (M14)     | ❌              | ✅         | ✅         |
 * | Recent signals on dashboard | 2               | 4          | 4          |
 * | Top campaigns breakdown     | ❌              | ✅         | ✅         |
 * | Client workspaces (M40)     | ❌              | ❌         | ✅         |
 *
 * Server-side limits (AI requests, connected accounts, reports, data history)
 * stay enforced by Module 36 (`src/lib/usage/tracker.ts`) and Supabase RLS.
 */

/** free < pro < agency */
export const PLAN_RANK: Record<PlanId, number> = { free: 0, pro: 1, agency: 2 };

/** True when `plan` includes everything in `minimum` (free < pro < agency). */
export function hasMinimumPlan(plan: PlanId, minimum: PlanId): boolean {
  return PLAN_RANK[plan] >= PLAN_RANK[minimum];
}

export interface PlanRangeOption {
  key: PeriodPreset;
  label: string;
}

export interface PlanDashboardAccess {
  plan: PlanId;
  planName: string;
  /** Date ranges this plan is allowed to query. */
  ranges: PlanRangeOption[];
  /** Ranges rendered with a lock icon and an upgrade link. */
  lockedRanges: PlanRangeOption[];
  /** Fallback when ?range= is missing or not permitted for the plan. */
  defaultRange: PeriodPreset;
  /** Period comparison deltas (Module 14) are a paid feature. */
  compareEnabled: boolean;
  /** How many anomaly/change signals the dashboard lists. */
  maxSignals: number;
  /** Pro & Agency — top-campaign breakdown card. */
  showTopCampaigns: boolean;
  /** Agency only — client workspace portfolio (Module 40). */
  showAgencyPortfolio: boolean;
}

export function getHistoryRangeOptions(
  access: PlanDashboardAccess,
  maxHistoryDays: number,
): { ranges: PlanRangeOption[]; lockedRanges: PlanRangeOption[] } {
  const daysByRange: Record<string, number> = { "7d": 7, "14d": 14, "30d": 30, "90d": 90 };
  const ranges = access.ranges.filter(
    (range) => (daysByRange[range.key] ?? Number.MAX_SAFE_INTEGER) <= maxHistoryDays,
  );
  const lockedByKey = new Map(
    [
      ...access.lockedRanges,
      ...access.ranges.filter(
        (range) => (daysByRange[range.key] ?? Number.MAX_SAFE_INTEGER) > maxHistoryDays,
      ),
    ].map((range) => [range.key, range]),
  );

  if (ranges.length === 0 && maxHistoryDays > 0) {
    ranges.push({
      key: `${maxHistoryDays}d`,
      label: `${maxHistoryDays} ${maxHistoryDays === 1 ? "day" : "days"}`,
    });
  }

  return { ranges, lockedRanges: [...lockedByKey.values()] };
}

const CORE_RANGES: PlanRangeOption[] = [
  { key: "7d", label: "7 Days" },
  { key: "14d", label: "14 Days" },
  { key: "30d", label: "30 Days" },
];

const LONG_RANGE: PlanRangeOption = { key: "90d", label: "90 Days" };

/** Maps a workspace plan to what its dashboard may show. */
export function getDashboardAccess(plan: PlanId): PlanDashboardAccess {
  const paid = hasMinimumPlan(plan, "pro");
  return {
    plan,
    planName: PLAN_CATALOG[plan].name,
    ranges: paid ? [...CORE_RANGES, LONG_RANGE] : [...CORE_RANGES],
    lockedRanges: paid ? [] : [LONG_RANGE],
    defaultRange: "30d",
    compareEnabled: paid,
    maxSignals: paid ? 4 : 2,
    showTopCampaigns: paid,
    showAgencyPortfolio: plan === "agency",
  };
}
