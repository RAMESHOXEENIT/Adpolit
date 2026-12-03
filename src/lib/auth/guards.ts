import { redirect } from "next/navigation";

import type { OrgRole } from "@/types/database";
import { createClient } from "@/lib/supabase/server";

/**
 * Module 03 / 04 / 33 — Auth guards & permissions.
 * Every server action / page starts with requireUser() then requireOrg().
 */

export async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");
  return { supabase, user };
}

/**
 * Cached lookup of the user's active organization membership.
 * Reduces DB round-trips on every page load by caching per-user for 5 minutes.
 */
const getUserMembership = async (userId: string) => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organization_users")
    .select("organization_id, role, organizations(name)")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) return null;
  return data;
};

/**
 * Module 04 — Organization / Workspace
 * Loads the user's membership for a given organization (RLS enforces access).
 */
export async function requireOrg(organizationId?: string) {
  const { supabase, user } = await requireUser();

  let orgId = organizationId ?? (await getActiveOrgId());

  if (!orgId) {
    const membership = await getUserMembership(user.id);
    if (!membership) redirect("/onboarding");
    orgId = membership.organization_id;
  }

  const { data: membership, error } = await supabase
    .from("organization_users")
    .select("organization_id, role")
    .eq("user_id", user.id)
    .eq("organization_id", orgId)
    .maybeSingle();

  if (error) throw new Error(`Unable to verify workspace access: ${error.message}`);
  if (!membership) redirect("/onboarding");

  return {
    supabase,
    user,
    organizationId: membership.organization_id,
    role: membership.role as OrgRole,
  };
}

/**
 * Cached session lookup — avoids a separate Supabase round-trip on every call.
 */
export async function getActiveOrgId(): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new Error(`Unable to load the authenticated session: ${error.message}`);
  return data.session?.user.app_metadata?.active_organization_id ?? null;
}

/** Module 33 — Role-based permission check. */
const ROLE_HIERARCHY: Record<OrgRole, number> = { viewer: 0, member: 1, admin: 2, owner: 3 };

const PERMISSIONS = {
  "dashboard:view": "viewer",
  "chat:use": "viewer",
  "recommendations:view": "viewer",
  "connections:connect": "viewer",
  "recommendations:decide": "member",
  "reports:view": "viewer",
  "reports:create": "member",
  "connections:manage": "admin",
  "settings:manage": "admin",
  "users:manage": "admin",
  "billing:manage": "owner",
  "actions:propose": "member",
  "actions:approve": "owner",
} as const satisfies Record<string, OrgRole>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: OrgRole, permission: Permission): boolean {
  const required = PERMISSIONS[permission];
  return ROLE_HIERARCHY[role] >= ROLE_HIERARCHY[required];
}

export async function requirePermission(permission: Permission, organizationId?: string) {
  const ctx = await requireOrg(organizationId);
  if (!can(ctx.role, permission)) {
    redirect("/dashboard?error=forbidden");
  }
  return ctx;
}

/**
 * Module 33 (extended) — Platform superadmin.
 *
 * A superadmin sits ABOVE organization roles and can inspect everything for
 * registered users: accounts, organizations, connections, campaigns, KPIs,
 * recommendations and audit logs.
 *
 * The flag lives in auth.users.app_metadata.platform_role and can only be
 * written with the service-role key (Supabase dashboard or the guarded
 * /api/admin/users/[id] endpoint) — users can never grant it to themselves.
 */
export function isSuperadmin(user: { app_metadata?: Record<string, unknown> } | null): boolean {
  const meta = user?.app_metadata;
  if (!meta) return false;
  if (meta.platform_role === "superadmin") return true;
  const roles = meta.roles;
  return Array.isArray(roles) && roles.includes("superadmin");
}

/** Redirects non-superadmins to the dashboard. Use at the top of every /admin page. */
export async function requireSuperadmin() {
  const { supabase, user } = await requireUser();
  if (!isSuperadmin(user)) {
    redirect("/dashboard?error=forbidden");
  }
  return { supabase, user };
}
