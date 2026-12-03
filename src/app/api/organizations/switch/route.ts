import { NextResponse } from "next/server";

import { requireUser } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit/logger";

/**
 * Module 04 — Organization switching.
 * Sets active_organization_id on the user's app_metadata (service role),
 * so middleware/guards can resolve the active workspace.
 */
export async function POST(request: Request) {
  const { user } = await requireUser();
  const body = (await request.json()) as { organizationId?: string };
  if (!body.organizationId) {
    return NextResponse.json({ error: "organizationId required" }, { status: 400 });
  }

  const admin = createAdminClient();

  // Verify membership before switching.
  const { data: membership } = await admin
    .from("organization_users")
    .select("id")
    .eq("organization_id", body.organizationId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!membership) {
    return NextResponse.json({ error: "Not a member of this organization" }, { status: 403 });
  }

  const { error } = await admin.auth.admin.updateUserById(user.id, {
    app_metadata: { ...user.app_metadata, active_organization_id: body.organizationId },
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    organizationId: body.organizationId,
    actorUserId: user.id,
    action: "organization.switched",
    entityType: "organization",
    entityId: body.organizationId,
    metadata: {},
  });

  return NextResponse.json({ ok: true });
}
