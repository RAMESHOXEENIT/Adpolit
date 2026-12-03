import type { BusinessEvent } from "@/types/database";
import { createClient } from "@/lib/supabase/server";

/**
 * Module 18 — Business Events
 *
 * User-recorded context that may explain performance changes:
 * closures, vacations, holidays, new services, promotions, website or
 * phone-system changes, reduced hours.
 *
 * The AI MUST check these before suggesting an advertising problem.
 */

export const BUSINESS_EVENT_TYPES = [
  "closure",
  "vacation",
  "holiday_hours",
  "new_service",
  "promotion",
  "website_change",
  "phone_system_change",
  "reduced_hours",
  "other",
] as const;

export type BusinessEventType = (typeof BUSINESS_EVENT_TYPES)[number];

export async function createBusinessEvent(
  organizationId: string,
  userId: string,
  input: {
    title: string;
    description?: string;
    event_type: BusinessEventType;
    start_date: string;
    end_date?: string;
  }
): Promise<BusinessEvent | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("business_events")
    .insert({
      organization_id: organizationId,
      created_by: userId,
      ...input,
      description: input.description ?? null,
      end_date: input.end_date ?? null,
    })
    .select("*")
    .single();
  return (data as BusinessEvent) ?? null;
}

/** Events overlapping a date range — used by the AI context builder. */
export async function getBusinessEventsInRange(
  organizationId: string,
  start: string,
  end: string
): Promise<BusinessEvent[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("business_events")
    .select("*")
    .eq("organization_id", organizationId)
    .lte("start_date", end)
    .or(`end_date.is.null,end_date.gte.${start}`)
    .order("start_date", { ascending: false });
  return (data as BusinessEvent[]) ?? [];
}
