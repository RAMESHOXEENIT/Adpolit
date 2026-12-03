import Link from "next/link";

import { requireOrg } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { AdConnection } from "@/types/database";

/** Module 34 — Settings → Advertising (connections overview). */
export default async function AdvertisingSettingsPage() {
  const { organizationId } = await requireOrg();

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("ad_connections")
    .select("id, provider, provider_account_id, account_label, status, last_synced_at")
    .eq("organization_id", organizationId);
  if (error) throw new Error(`Unable to load advertising connections: ${error.message}`);

  const connections = (data as unknown as Array<Omit<AdConnection, "credentials">>) ?? [];

  return (
    <div className="max-w-2xl space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Connected accounts</CardTitle>
          <CardDescription>Manage advertising platform connections</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {connections.length === 0 && (
            <p className="text-sm text-muted-foreground">No accounts connected.</p>
          )}
          {connections.map((c) => {
            const pendingSelection = c.provider_account_id.startsWith("pending_selection:");
            return (
              <div key={c.id} className="flex items-center justify-between gap-3 text-sm">
                <span>
                  {c.account_label ?? c.provider_account_id}{" "}
                  <span className="text-muted-foreground">({c.provider})</span>
                </span>
                {pendingSelection ? (
                  <Link href={`/connections/${c.provider}/select`} className="text-primary hover:underline">
                    Select account
                  </Link>
                ) : (
                  <Badge variant={c.status === "connected" ? "success" : "warning"}>{c.status}</Badge>
                )}
              </div>
            );
          })}
          <Link href="/connections" className="inline-block text-sm underline">
            Manage connections
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
