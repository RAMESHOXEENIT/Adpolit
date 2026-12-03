import { requireOrg } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseMetaCredentials } from "@/lib/meta/credentials";
import { MetaMarketingClient } from "@/lib/meta/marketing-client";
import { AccountSelectList } from "@/components/account-select-list";

/** Module 27 — list Meta ad accounts granted to the connected user. */
export default async function MetaAccountSelectPage() {
  const { organizationId, user } = await requireOrg();
  const admin = createAdminClient();
  const { data: connection, error } = await admin
    .from("ad_connections")
    .select("id, credentials")
    .eq("organization_id", organizationId)
    .eq("provider", "meta")
    .eq("connected_by", user.id)
    .like("provider_account_id", "pending_selection:%")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let accounts: Array<{ id: string; name: string; currency: string; status: string }> = [];
  let loadError: string | null = error?.message ?? null;

  if (!error && connection) {
    try {
      const credentials = parseMetaCredentials(connection.credentials);
      if (credentials.expires_at && credentials.expires_at <= Date.now()) {
        throw new Error("Your Meta access token has expired. Reconnect Meta Ads.");
      }

      const available = await new MetaMarketingClient(credentials.access_token).listAdAccounts();
      accounts = available.map((account) => ({
        id: account.id,
        name: account.name,
        currency: account.currency,
        status: account.account_status === 1 ? "Active" : `Status ${account.account_status}`,
      }));
    } catch (err) {
      loadError = err instanceof Error ? err.message : "Unable to load Meta ad accounts.";
    }
  } else if (!error) {
    loadError = "No pending Meta connection found. Connect Meta Ads again to choose an account.";
  }

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold">Select a Meta Ads account</h1>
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
          provider="meta"
        />
      </div>
    </div>
  );
}
