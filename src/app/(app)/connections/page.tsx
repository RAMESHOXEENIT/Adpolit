import { can, requireOrg } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { FEATURES } from "@/lib/config/features";
import { SyncButton } from "@/components/sync-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MicrosoftAdsConnect } from "@/components/microsoft-ads-connect";
import { UserAdProviderConnect } from "@/components/user-ad-provider-connect";
import type { AdConnection, SyncJob } from "@/types/database";
import { getAdProviderSetup } from "@/lib/connections/provider-config";
import Link from "next/link";

/**
 * Advertising connections hub.
 * Connect supported ad platforms, monitor sync status, trigger manual sync.
 */
export default async function ConnectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { supabase, organizationId, user, role } = await requireOrg();
  const { error } = await searchParams;
  const googleSetup = getAdProviderSetup("google");
  const metaSetup = getAdProviderSetup("meta");

  const admin = createAdminClient();
  const { data: connections, error: connectionsError } = await admin
    .from("ad_connections")
    .select("id, provider, provider_account_id, account_label, status, last_synced_at, connected_by")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false });
  if (connectionsError) throw new Error(`Unable to load advertising connections: ${connectionsError.message}`);

  const { data: jobs, error: jobsError } = await supabase
    .from("sync_jobs")
    .select("id, connection_id, type, status, records_synced, error, created_at")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(10);
  if (jobsError) throw new Error(`Unable to load recent sync jobs: ${jobsError.message}`);

  const list = (connections as unknown as Array<Omit<AdConnection, "credentials">>) ?? [];
  const jobList = (jobs as unknown as SyncJob[]) ?? [];

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold">Advertising connections</h1>
      <p className="text-sm text-muted-foreground">
        Securely connect your ad accounts. Tokens are encrypted server-side and never exposed to the
        browser.
      </p>

      {error && (
        <p className="mt-4 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {connectionErrorMessage(error)}
        </p>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Google Ads</CardTitle>
              <Badge variant={FEATURES.googleAds && googleSetup.configured ? "success" : "secondary"}>
                {googleSetup.configured ? "Available" : "Setup required"}
              </Badge>
            </div>
            <CardDescription>OAuth → select account → sync campaigns & performance</CardDescription>
          </CardHeader>
          <CardContent>
            {FEATURES.googleAds && googleSetup.configured ? (
              <UserAdProviderConnect provider="google" />
            ) : (
              <p className="text-xs text-muted-foreground">
                Configure {googleSetup.missing.join(", ") || "Google Ads"} in the server environment, then restart the app.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Meta Ads</CardTitle>
              <Badge variant={FEATURES.metaAds && metaSetup.configured ? "success" : "secondary"}>
                {metaSetup.configured ? "Available" : "Setup required"}
              </Badge>
            </div>
            <CardDescription>Connect your Meta account, select an ad account, then sync campaigns and daily performance.</CardDescription>
          </CardHeader>
          <CardContent>
            {FEATURES.metaAds && metaSetup.configured ? (
              <UserAdProviderConnect provider="meta" />
            ) : (
              <p className="text-xs text-muted-foreground">
                Configure {metaSetup.missing.join(", ") || "Meta Ads"} in the server environment, then restart the app.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Microsoft Ads</CardTitle>
              <Badge variant={FEATURES.microsoftAds ? "success" : "secondary"}>
                {FEATURES.microsoftAds ? "Connect your account" : "Unavailable"}
              </Badge>
            </div>
            <CardDescription>Connect Microsoft Advertising and sync daily campaign performance.</CardDescription>
          </CardHeader>
          <CardContent>
            {FEATURES.microsoftAds ? (
              <MicrosoftAdsConnect />
            ) : (
              <p className="text-xs text-muted-foreground">Microsoft Ads connections are currently unavailable.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Connected accounts</h2>
        <div className="mt-3 grid gap-3">
          {list.length === 0 && <p className="text-sm text-muted-foreground">No accounts connected yet.</p>}
          {list.map((c) => {
            const pendingSelection = c.provider_account_id.startsWith("pending_selection:");
            return (
              <Card key={c.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div>
                  <div className="font-medium">{c.account_label ?? c.provider_account_id}</div>
                  <div className="text-xs text-muted-foreground">
                    {c.provider} · {pendingSelection ? "ad account not selected" : c.provider_account_id}
                    {c.last_synced_at ? ` · last sync ${new Date(c.last_synced_at).toLocaleString()}` : " · never synced"}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={pendingSelection ? "warning" : c.status === "connected" ? "success" : "warning"}>
                    {pendingSelection ? "Select account" : c.status}
                  </Badge>
                  {pendingSelection && (can(role, "connections:manage") || c.connected_by === user.id) ? (
                    <Link href={`/connections/${c.provider}/select`} className="rounded-md border px-3 py-1.5 text-sm hover:bg-accent">
                      Select account
                    </Link>
                  ) : !pendingSelection && (can(role, "connections:manage") || c.connected_by === user.id) ? (
                    <SyncButton connectionId={c.id} />
                  ) : (
                    <span className="text-xs text-muted-foreground">Connected by another workspace member</span>
                  )}
                </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Recent syncs</h2>
        <div className="mt-3 space-y-2">
          {jobList.length === 0 && <p className="text-sm text-muted-foreground">No sync jobs yet.</p>}
          {jobList.map((j) => (
            <div key={j.id} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
              <span>
                {j.type} · {new Date(j.created_at).toLocaleString()} · {j.records_synced} records
              </span>
              <Badge
                variant={
                  j.status === "completed" ? "success" : j.status === "failed" ? "destructive" : "secondary"
                }
              >
                {j.status}
              </Badge>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function connectionErrorMessage(error: string): string {
  const messages: Record<string, string> = {
    google_not_configured: "Save your Google OAuth client ID, client secret, and Ads developer token below before connecting.",
    google_access_denied: "Google authorization was cancelled or denied. Retry and grant the requested Google Ads permissions.",
    google_refresh_token_missing: "Google did not return a refresh token. Reconnect and approve offline access; revoke the app in your Google account first if necessary.",
    google_oauth_failed: "Google Ads could not complete authorization. Check the OAuth consent screen, authorized redirect URI, and Google Ads API access.",
    oauth_failed: "Google Ads could not complete authorization. Check the OAuth consent screen, authorized redirect URI, and Google Ads API access.",
    meta_not_configured: "Save your Meta app ID and app secret below before connecting.",
    meta_access_denied: "Meta authorization was cancelled or denied. Retry and grant the requested ad account permissions.",
    meta_oauth_failed: "Meta Ads could not complete authorization. Check the Meta app mode, app review permissions, and valid OAuth redirect URI.",
    microsoft_not_configured: "Add your Microsoft OAuth client ID, client secret, and Microsoft Advertising developer token below before connecting.",
    microsoft_access_denied: "Microsoft authorization was cancelled or denied. Retry and accept the requested Microsoft Advertising permissions.",
    microsoft_oauth_failed: "Microsoft Ads could not complete authorization. Check your app's redirect URI, supported account types, OAuth client credentials, and Advertising developer token.",
    state_mismatch: "The sign-in request expired or no longer matches this browser session. Start the connection again.",
  };
  return messages[error] ?? "The advertising account could not be connected. Check the platform setup and try again.";
}
