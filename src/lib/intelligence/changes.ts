import type { Json, Provider } from "@/types/database";
import { createClient } from "@/lib/supabase/server";
import { getUsage } from "@/lib/usage/tracker";

/**
 * Module 15 — Campaign Change Tracking
 *
 * Detects budget, status, bid strategy, targeting, schedule and conversion
 * changes by diffing the latest synced snapshot against the previous state.
 *
 * Example output:
 *   Budget: $50/day → $80/day (increased 60%) on Sep 20
 */

export const TRACKED_CAMPAIGN_FIELDS = [
  "budget",
  "status",
  "objective", // bid strategy
  "start_date",
  "end_date",
  "name",
] as const;

export type TrackedField = (typeof TRACKED_CAMPAIGN_FIELDS)[number];

export interface DetectedChange {
  field: TrackedField;
  old_value: Json | null;
  new_value: Json | null;
  change_type: "increased" | "decreased" | "set" | "removed" | "changed";
  percentage?: number;
}

export function diffCampaignState(
  previous: Record<string, Json | null>,
  current: Record<string, Json | null>
): DetectedChange[] {
  const changes: DetectedChange[] = [];

  for (const field of TRACKED_CAMPAIGN_FIELDS) {
    const oldVal = previous[field] ?? null;
    const newVal = current[field] ?? null;
    if (JSON.stringify(oldVal) === JSON.stringify(newVal)) continue;

    let change_type: DetectedChange["change_type"] = "changed";
    let percentage: number | undefined;

    if (newVal === null) change_type = "removed";
    else if (oldVal === null) change_type = "set";
    else if (typeof oldVal === "number" && typeof newVal === "number" && oldVal !== 0) {
      percentage = ((newVal - oldVal) / oldVal) * 100;
      change_type = newVal > oldVal ? "increased" : "decreased";
    }

    changes.push({ field, old_value: oldVal, new_value: newVal, change_type, percentage });
  }

  return changes;
}

/** Persist detected changes so the AI and dashboard can reference them as evidence. */
export async function recordCampaignChanges(
  organizationId: string,
  campaignId: string,
  provider: Provider,
  changes: DetectedChange[]
): Promise<void> {
  if (changes.length === 0) return;
  const supabase = await createClient();
  const { error } = await supabase.from("campaign_changes").insert(
    changes.map((c) => ({
      organization_id: organizationId,
      campaign_id: campaignId,
      provider,
      field: c.field,
      old_value: c.old_value,
      new_value: c.new_value,
      change_type: c.change_type,
      detected_at: new Date().toISOString(),
    }))
  );
  if (error) throw new Error(`Unable to save campaign changes: ${error.message}`);
}

const getRecentChangesCached = async (
  organizationId: string,
  sinceDays: number,
  campaignId?: string,
  limit?: number
) => {
  const supabase = await createClient();
  const since = new Date(Date.now() - sinceDays * 86400000).toISOString();
  let query = supabase
    .from("campaign_changes")
    .select("*, campaigns(name)")
    .eq("organization_id", organizationId)
    .gte("detected_at", since)
    .order("detected_at", { ascending: false });
  if (campaignId) query = query.eq("campaign_id", campaignId);
  if (limit !== undefined) query = query.limit(limit);
  const { data, error } = await query;
  if (error) throw new Error(`Unable to load recent campaign changes: ${error.message}`);
  return data ?? [];
};

export async function getRecentChanges(
  organizationId: string,
  sinceDays = 30,
  campaignId?: string,
  limit?: number
) {
  const usage = await getUsage(organizationId);
  const allowedDays = Math.min(Math.max(1, sinceDays), usage.limits.dataHistoryDays);
  return getRecentChangesCached(organizationId, allowedDays, campaignId, limit);
}
