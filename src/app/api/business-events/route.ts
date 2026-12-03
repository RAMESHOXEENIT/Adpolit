import { NextResponse } from "next/server";

import { requirePermission } from "@/lib/auth/guards";
import { createBusinessEvent, type BusinessEventType } from "@/lib/intelligence/business-events";

/** Module 18 — Business events API. */
export async function GET(request: Request) {
  const { organizationId } = await requirePermission("dashboard:view");
  const { searchParams } = new URL(request.url);
  const start = searchParams.get("start") ?? "1970-01-01";
  const end = searchParams.get("end") ?? "2999-12-31";

  const { getBusinessEventsInRange } = await import("@/lib/intelligence/business-events");
  const events = await getBusinessEventsInRange(organizationId, start, end);
  return NextResponse.json({ events });
}

export async function POST(request: Request) {
  const { organizationId, user } = await requirePermission("recommendations:decide");
  const body = (await request.json()) as {
    title?: string;
    description?: string;
    event_type?: BusinessEventType;
    start_date?: string;
    end_date?: string;
  };

  if (!body.title || !body.event_type || !body.start_date) {
    return NextResponse.json({ error: "title, event_type, start_date required" }, { status: 400 });
  }

  const event = await createBusinessEvent(organizationId, user.id, {
    title: body.title,
    description: body.description,
    event_type: body.event_type,
    start_date: body.start_date,
    end_date: body.end_date,
  });

  return NextResponse.json({ event });
}
