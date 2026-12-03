import { requireOrg } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { decrypt } from "@/lib/security/credentials";
import { GoogleAdsClient, type GoogleAdsCredentials } from "@/lib/google/ads-client";
import { AccountSelectList } from "@/components/account-select-list";

/**
 * Module 08 — Google Ads Account Selection
 * Displays: account name, customer id, currency, account status.
 * Selecting an account saves it to ad_connections and starts the initial sync.
 */
export default async function GoogleAccountSelectPage() {
  const { organizationId, user } = await requireOrg();

  const admin = createAdminClient();
  const { data: connection, error: connectionError } = await admin
    .from("ad_connections")
    .select("id, credentials")
    .eq("organization_id", organizationId)
    .eq("provider", "google")
    .eq("connected_by", user.id)
    .like("provider_account_id", "pending_selection:%")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (connectionError) {
    throw new Error(`Unable to load pending Google Ads connection: ${connectionError.message}`);
  }

  let accounts: Array<{ id: string; name: string; currency: string; status: string }> = [];
  let loadError: string | null = null;

  try {
    const raw = connection?.credentials as { p?: string } | string | null;
    const envelope = typeof raw === "string" ? raw : raw?.p;
    if (!connection || !envelope) throw new Error("No pending Google connection found — connect Google Ads first.");
    const creds = JSON.parse(decrypt(envelope)) as GoogleAdsCredentials;
    const client = new GoogleAdsClient(creds);
    accounts = await client.listAccessibleCustomers();
  } catch (err) {
    loadError = String(err);
  }

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold">Select a Google Ads account</h1>
      <p className="text-sm text-muted-foreground">
        Choose the ad account this workspace should analyze.
      </p>

      <div className="mt-6">
        <AccountSelectList
          connectionId={connection?.id ?? ""}
          accounts={accounts}
          error={loadError}
          organizationId={organizationId}
          userId={user.id}
        />
      </div>
    </div>
  );
}
