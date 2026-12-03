import { requirePermission } from "@/lib/auth/guards";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

/** Module 37 — Audit log viewer (admin+). */
export default async function AuditSettingsPage() {
  const { supabase, organizationId } = await requirePermission("users:manage");

  const { data, error } = await supabase
    .from("audit_logs")
    .select("id, action, entity_type, entity_id, actor_user_id, metadata, created_at")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(`Unable to load audit logs: ${error.message}`);

  return (
    <div className="max-w-3xl">
      <Card>
        <CardHeader>
          <CardTitle>Audit logs</CardTitle>
          <CardDescription>
            Logins, connections, permission changes, recommendation decisions, AI tool calls
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {(data ?? []).length === 0 && (
            <p className="text-sm text-muted-foreground">No audit entries yet.</p>
          )}
          {(data ?? []).map((log) => (
            <div key={log.id} className="flex items-center justify-between gap-3 text-sm">
              <div className="flex items-center gap-2">
                <Badge variant="outline">{log.action}</Badge>
                {log.entity_type && <span className="text-muted-foreground">{log.entity_type}</span>}
              </div>
              <span className="text-xs text-muted-foreground">
                {new Date(log.created_at).toLocaleString()}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
