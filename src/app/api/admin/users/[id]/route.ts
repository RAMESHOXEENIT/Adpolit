import { NextResponse } from "next/server";

import { requireSuperadmin, isSuperadmin } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit/logger";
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

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: targetUserId } = await params;
  const { user: viewer } = await requireSuperadmin();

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
        const { error } = await admin.auth.admin.generateLink({
          type: "recovery",
          email,
          options: { redirectTo: `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/reset-password` },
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
