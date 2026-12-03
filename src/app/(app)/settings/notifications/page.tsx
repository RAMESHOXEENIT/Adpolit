import { requireOrg } from "@/lib/auth/guards";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const NOTIFICATION_TYPES = [
  "CPL increase",
  "Lead decrease",
  "Campaign stopped",
  "Budget changed",
  "Sync failed",
  "New recommendation",
  "Weekly report ready",
];

/** Module 34 — Settings → Notifications (Module 32). */
export default async function NotificationSettingsPage() {
  const { supabase, organizationId } = await requireOrg();

  const { data, error } = await supabase
    .from("notifications")
    .select("id, type, title, read_at, created_at")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw new Error(`Unable to load notifications: ${error.message}`);

  return (
    <div className="grid max-w-3xl gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Notification types</CardTitle>
          <CardDescription>Per-type preferences (toggle wiring coming in Phase 12)</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {NOTIFICATION_TYPES.map((t) => (
            <Badge key={t} variant="secondary">
              {t}
            </Badge>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent notifications</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {(data ?? []).length === 0 && (
            <p className="text-sm text-muted-foreground">No notifications yet.</p>
          )}
          {(data ?? []).map((n) => (
            <div key={n.id} className="flex items-center justify-between text-sm">
              <span className={n.read_at ? "text-muted-foreground" : "font-medium"}>{n.title}</span>
              <Badge variant="outline">{n.type}</Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
