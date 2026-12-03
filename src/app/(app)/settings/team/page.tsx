import { requireOrg } from "@/lib/auth/guards";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { OrganizationUser } from "@/types/database";
import { TeamInviteForm } from "@/components/team-invite-form";
import { TeamMemberRoleSelect } from "@/components/team-member-role-select";

/** Module 33 — Users & permissions, invitations, and role management. */
export default async function TeamSettingsPage() {
  const { supabase, organizationId, role } = await requireOrg();

  const { data, error } = await supabase
    .from("organization_users")
    .select("id, user_id, role, created_at")
    .eq("organization_id", organizationId);
  if (error) throw new Error(`Unable to load team members: ${error.message}`);

  const members = (data as unknown as OrganizationUser[]) ?? [];

  return (
    <div className="max-w-2xl">
      <Card>
        <CardHeader>
          <CardTitle>Team members</CardTitle>
          <CardDescription>Roles are enforced by organization permissions and database policies.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {(role === "owner" || role === "admin") && (
              <div className="border-b pb-4">
                <TeamInviteForm canInviteAdmins={role === "owner"} />
              </div>
            )}
          {members.map((m) => (
            <div key={m.id} className="flex items-center justify-between text-sm">
              <span className="font-mono text-xs">{m.user_id}</span>
              <div className="flex items-center gap-2">
                <Badge variant={m.role === "owner" ? "default" : "secondary"}>{m.role}</Badge>
                {m.role !== "owner" && (role === "owner" || m.role !== "admin") && (
                  (role === "owner" || role === "admin") && (
                    <TeamMemberRoleSelect
                      userId={m.user_id}
                      initialRole={m.role as "admin" | "member" | "viewer"}
                      roles={role === "owner" ? ["admin", "member", "viewer"] : ["member", "viewer"]}
                    />
                  )
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
