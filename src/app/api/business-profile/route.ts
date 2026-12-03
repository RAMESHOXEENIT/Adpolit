import { NextResponse } from "next/server";

import { requireOrg } from "@/lib/auth/guards";
import { writeAuditLog } from "@/lib/audit/logger";

/** Module 05 — upsert the business profile for the active organization. */
export async function POST(request: Request) {
  const { supabase, organizationId, user, role } = await requireOrg();
  if (role !== "admin" && role !== "owner") {
    return NextResponse.json({ error: "Admin role required" }, { status: 403 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  delete body.organizationId;

  const { error } = await supabase.from("business_profiles").upsert(
    {
      organization_id: organizationId,
      ...(body as Record<string, never>),
    },
    { onConflict: "organization_id" }
  );

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    organizationId,
    actorUserId: user.id,
    action: "business_profile.updated",
    entityType: "business_profile",
    entityId: organizationId,
    metadata: { keys: Object.keys(body) },
  });

  return NextResponse.json({ ok: true });
}
