import { NextResponse } from "next/server";

import { requireSuperadmin, isSuperadmin } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit/logger";
import { env } from "@/lib/config/env";
import { isValidProfileEmail, isValidTimezone } from "@/lib/profile";
import { safeError } from "@/lib/utils";

/**
 * Platform superadmin — user management actions.
 *
 * Actions:
 *   grant_superadmin | revoke_superadmin | ban | unban | send_reset
 *
 * Guarded by requireSuperadmin(), service-role on the backend, and every
 * action is written to audit_logs (organization_id = null, platform-level).
 */
const VALID_ACTIONS = new Set(["grant_superadmin", "revoke_superadmin", "ban", "unban", "send_reset"]);

const PROFILE_FIELDS = [
  { request: "fullName", metadata: "full_name", maxLength: 100 },
  { request: "contactPhone", metadata: "contact_phone", maxLength: 40 },
  { request: "timezone", metadata: "timezone", maxLength: 64 },
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: targetUserId } = await params;
  const { user: viewer, supabase } = await requireSuperadmin();

  const body = (await request.json().catch(() => ({}))) as { action?: string };
  const action = body.action ?? "";
  if (!VALID_ACTIONS.has(action)) {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  // No self-mutation for privilege/ban actions (prevents lockout).
  if (targetUserId === viewer.id && ["grant_superadmin", "revoke_superadmin", "ban"].includes(action)) {
    return NextResponse.json({ error: "You cannot perform this action on your own account" }, { status: 400 });
  }

  const admin = createAdminClient();

  const { data: target } = await admin.auth.admin.getUserById(targetUserId);
  if (!target.user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  try {
    switch (action) {
      case "grant_superadmin":
      case "revoke_superadmin": {
        const current = (target.user.app_metadata ?? {}) as Record<string, unknown>;
        const next = { ...current };
        if (action === "grant_superadmin") next.platform_role = "superadmin";
        else delete next.platform_role;
        const { error } = await admin.auth.admin.updateUserById(targetUserId, { app_metadata: next });
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        break;
      }
      case "ban":
      case "unban": {
        // GoTrue admin API bans via ban_duration; "none" lifts the ban.
        const attrs = (
          action === "ban" ? { ban_duration: "8760000h" } : { ban_duration: "none" }
        ) as never;
        const { error } = await admin.auth.admin.updateUserById(targetUserId, attrs);
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        break;
      }
      case "send_reset": {
        const email = target.user.email;
        if (!email) return NextResponse.json({ error: "User has no email address" }, { status: 400 });
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: new URL("/reset-password", env.app.url).toString(),
        });
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        break;
      }
    }

    await writeAuditLog({
      organizationId: null,
      actorUserId: viewer.id,
      action: `superadmin.${action}`,
      entityType: "user",
      entityId: targetUserId,
      metadata: {
        target_email: target.user.email ?? null,
        viewer_superadmin: isSuperadmin(viewer),
      },
    });

    return NextResponse.json({ ok: true, action });
  } catch (err) {
    return NextResponse.json({ error: safeError(err) }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: targetUserId } = await params;
  const { user: viewer } = await requireSuperadmin();
  if (targetUserId === viewer.id) {
    return NextResponse.json(
      { error: "Use your own profile settings to update this account." },
      { status: 400 }
    );
  }

  const body: unknown = await request.json().catch(() => null);
  if (!isRecord(body)) {
    return NextResponse.json({ error: "Invalid profile data." }, { status: 400 });
  }
  const allowedFields = new Set(["email", ...PROFILE_FIELDS.map((field) => field.request)]);
  if (Object.keys(body).some((key) => !allowedFields.has(key))) {
    return NextResponse.json({ error: "Profile data contains unsupported fields." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data, error: lookupError } = await admin.auth.admin.getUserById(targetUserId);
  if (lookupError) return NextResponse.json({ error: lookupError.message }, { status: 500 });
  if (!data.user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const updates: { email?: string; user_metadata?: Record<string, unknown> } = {};
  const changedFields: string[] = [];
  if ("email" in body) {
    if (typeof body.email !== "string") {
      return NextResponse.json({ error: "Email must be a string." }, { status: 400 });
    }
    const email = body.email.trim().toLowerCase();
    if (!isValidProfileEmail(email)) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    if (email !== data.user.email?.toLowerCase()) {
      updates.email = email;
      changedFields.push("email");
    }
  }

  const metadata = { ...(data.user.user_metadata ?? {}) } as Record<string, unknown>;
  let metadataChanged = false;
  for (const field of PROFILE_FIELDS) {
    if (!(field.request in body)) continue;
    const value = body[field.request];
    if (typeof value !== "string") {
      return NextResponse.json({ error: `${field.request} must be a string.` }, { status: 400 });
    }
    const normalized = value.trim();
    if (normalized.length > field.maxLength) {
      return NextResponse.json(
        { error: `${field.request} must be ${field.maxLength} characters or fewer.` },
        { status: 400 }
      );
    }
    if (field.request === "timezone" && !isValidTimezone(normalized)) {
      return NextResponse.json({ error: "Enter a valid IANA timezone." }, { status: 400 });
    }
    if (normalized) metadata[field.metadata] = normalized;
    else delete metadata[field.metadata];
    changedFields.push(field.request);
    metadataChanged = true;
  }
  if (metadataChanged) updates.user_metadata = metadata;
  if (changedFields.length === 0) {
    return NextResponse.json({ error: "No profile changes were provided." }, { status: 400 });
  }

  try {
    const { error: updateError } = await admin.auth.admin.updateUserById(targetUserId, updates);
    if (updateError) return NextResponse.json({ error: updateError.message }, { status: 400 });

    await writeAuditLog({
      organizationId: null,
      actorUserId: viewer.id,
      action: "superadmin.user_profile.updated",
      entityType: "user",
      entityId: targetUserId,
      metadata: {
        changed_fields: changedFields,
        target_email: data.user.email ?? null,
      },
    });

    return NextResponse.json({ ok: true, changedFields });
  } catch (error) {
    return NextResponse.json({ error: safeError(error) }, { status: 500 });
  }
}
