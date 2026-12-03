import { NextResponse } from "next/server";

import { requireUser } from "@/lib/auth/guards";
import { writeAuditLog } from "@/lib/audit/logger";
import { createAdminClient } from "@/lib/supabase/admin";

/** Module 04 — Create organization + owner membership. */
export async function POST(request: Request) {
  const { user } = await requireUser();
  let body: { name?: unknown };
  try {
    body = (await request.json()) as { name?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) return NextResponse.json({ error: "Name is required" }, { status: 400 });
  if (name.length > 120) {
    return NextResponse.json({ error: "Workspace name must be 120 characters or fewer" }, { status: 400 });
  }

  const baseSlug =
    name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ||
    "workspace";
  const slug =
    baseSlug +
    "-" +
    Math.random().toString(36).slice(2, 7);

  // This server-only service-role operation is restricted to the authenticated
  // caller and creates the owner membership before any workspace data is exposed.
  const admin = createAdminClient();
  const { data: org, error } = await admin
    .from("organizations")
    .insert({ name, slug })
    .select("id, name")
    .single();

  if (error || !org) {
    return NextResponse.json({ error: error?.message ?? "Failed to create organization" }, { status: 500 });
  }

  const { error: memberError } = await admin.from("organization_users").insert({
    organization_id: org.id,
    user_id: user.id,
    role: "owner",
  });

  if (memberError) {
    const { error: cleanupError } = await admin.from("organizations").delete().eq("id", org.id);
    if (cleanupError) {
      console.error("[organizations] Failed to clean up incomplete workspace:", cleanupError);
    }
    console.error("[organizations] Failed to create owner membership:", memberError);
    return NextResponse.json({ error: "Failed to finish workspace setup. Please try again." }, { status: 500 });
  }

  await writeAuditLog({
    organizationId: org.id,
    actorUserId: user.id,
    action: "organization.created",
    entityType: "organization",
    entityId: org.id,
    metadata: { name },
  });

  return NextResponse.json({ organization: org });
}
