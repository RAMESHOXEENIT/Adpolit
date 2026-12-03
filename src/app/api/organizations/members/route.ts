import { NextResponse } from "next/server";

import { requirePermission } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit/logger";
import { env } from "@/lib/config/env";
import type { OrgRole } from "@/types/database";

const VALID_ROLES: OrgRole[] = ["admin", "member", "viewer"];

/** Module 33 — update a member's role (admin+). */
export async function PATCH(request: Request) {
  const { organizationId, user, role } = await requirePermission("users:manage");
  const body = (await request.json()) as { userId?: string; role?: string };

  if (!body.userId || !VALID_ROLES.includes(body.role as OrgRole)) {
    return NextResponse.json({ error: "userId and a valid role required" }, { status: 400 });
  }

  // Never allow changing your own role (prevents owner lockout).
  if (body.userId === user.id) {
    return NextResponse.json({ error: "Cannot change your own role" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: target, error: targetError } = await supabase
    .from("organization_users")
    .select("role")
    .eq("organization_id", organizationId)
    .eq("user_id", body.userId)
    .maybeSingle();
  if (targetError) return NextResponse.json({ error: targetError.message }, { status: 500 });
  if (!target) return NextResponse.json({ error: "Organization member not found" }, { status: 404 });
  if ((body.role === "admin" || target.role === "owner" || target.role === "admin") && role !== "owner") {
    return NextResponse.json({ error: "Only the organization owner can manage owner/admin roles" }, { status: 403 });
  }

  const { error } = await supabase
    .from("organization_users")
    .update({ role: body.role })
    .eq("organization_id", organizationId)
    .eq("user_id", body.userId);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    organizationId,
    actorUserId: user.id,
    action: "permission.changed",
    entityType: "organization_user",
    entityId: body.userId,
    metadata: { newRole: body.role, actorRole: role },
  });

  return NextResponse.json({ ok: true });
}

/** Invite an organization member through Supabase Auth (admin+). */
export async function POST(request: Request) {
  const { organizationId, user, role: actorRole } = await requirePermission("users:manage");
  let body: { email?: string; role?: string };
  try {
    body = (await request.json()) as { email?: string; role?: string };
  } catch {
    return NextResponse.json({ error: "A valid JSON request body is required" }, { status: 400 });
  }

  const email = body.email?.trim().toLowerCase();
  const requestedRole = body.role ?? "member";
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "A valid email address is required" }, { status: 400 });
  }
  if (requestedRole !== "member" && requestedRole !== "viewer" && requestedRole !== "admin") {
    return NextResponse.json({ error: "Invitations may be assigned member, viewer, or admin roles" }, { status: 400 });
  }
  if (requestedRole === "admin" && actorRole !== "owner") {
    return NextResponse.json({ error: "Only the organization owner may invite an admin" }, { status: 403 });
  }

  const admin = createAdminClient();
  const { data: invitation, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${env.app.url}/auth/callback?next=%2Fdashboard`,
  });
  if (inviteError) {
    return NextResponse.json({ error: `Failed to send invitation: ${inviteError.message}` }, { status: 400 });
  }
  const invitedUser = invitation.user;
  if (!invitedUser) {
    return NextResponse.json({ error: "Supabase did not return the invited user" }, { status: 502 });
  }

  const { data: existingMembership, error: membershipLookupError } = await admin
    .from("organization_users")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("user_id", invitedUser.id)
    .maybeSingle();
  if (membershipLookupError) {
    return NextResponse.json({ error: `Failed to check organization membership: ${membershipLookupError.message}` }, { status: 500 });
  }
  if (existingMembership) {
    return NextResponse.json({ error: "This user is already a member of the organization" }, { status: 409 });
  }

  const { error: insertError } = await admin.from("organization_users").insert({
    organization_id: organizationId,
    user_id: invitedUser.id,
    role: requestedRole,
  });
  if (insertError) {
    return NextResponse.json({ error: `Invitation sent but membership could not be created: ${insertError.message}` }, { status: 500 });
  }

  await writeAuditLog({
    organizationId,
    actorUserId: user.id,
    action: "organization.member_invited",
    entityType: "organization_user",
    entityId: invitedUser.id,
    metadata: { email, role: requestedRole, actorRole },
  });
  return NextResponse.json({ ok: true }, { status: 201 });
}
