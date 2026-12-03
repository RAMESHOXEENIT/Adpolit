import { AccountSelectList } from "@/components/account-select-list";
import { requireOrg } from "@/lib/auth/guards";
import { MicrosoftAdvertisingClient } from "@/lib/microsoft/ads-client";
import type { MicrosoftAdsCredentials } from "@/lib/microsoft/ads-client";
import { decrypt, encrypt } from "@/lib/security/credentials";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function MicrosoftAccountSelectPage() {
  const { organizationId, user } = await requireOrg();
  const admin = createAdminClient();
  const { data: connection, error } = await admin
    .from("ad_connections")
    .select("id, credentials")
    .eq("organization_id", organizationId)
    .eq("provider", "microsoft")
    .eq("connected_by", user.id)
    .like("provider_account_id", "pending_selection:%")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let accounts: Array<{ id: string; name: string; currency: string; status: string }> = [];
  let loadError: string | null = error?.message ?? null;
  if (!error && connection) {
    try {
      const credentials = parseCredentials(connection.credentials);
      const client = new MicrosoftAdvertisingClient(credentials);
      accounts = (await client.listAccounts()).map((account) => ({
        id: account.id,
        name: account.name,
        currency: account.currency,
        status: account.status,
      }));
      const refreshed = await client.getCredentialsWithCustomerId();
      const { error: credentialError } = await admin
        .from("ad_connections")
        .update({ credentials: { p: encrypt(JSON.stringify(refreshed)) } })
        .eq("id", connection.id)
        .eq("organization_id", organizationId)
        .eq("connected_by", user.id);
      if (credentialError) throw credentialError;
    } catch (err) {
      loadError = err instanceof Error ? err.message : "Unable to load Microsoft Ads accounts.";
    }
  } else if (!error) {
    loadError = "No pending Microsoft Ads connection found. Connect Microsoft Ads again to choose an account.";
  }

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold">Select a Microsoft Ads account</h1>
      <p className="text-sm text-muted-foreground">Choose the account this workspace should analyze.</p>
      <div className="mt-6">
        <AccountSelectList
          connectionId={connection?.id ?? ""}
          accounts={accounts}
          error={loadError}
          organizationId={organizationId}
          userId={user.id}
          provider="microsoft"
        />
      </div>
    </div>
  );
}

function parseCredentials(value: unknown): MicrosoftAdsCredentials {
  const raw = value as { p?: string } | string | null;
  const envelope = typeof raw === "string" ? raw : raw?.p;
  if (!envelope) throw new Error("Pending Microsoft Ads credentials are malformed");
  return JSON.parse(decrypt(envelope)) as MicrosoftAdsCredentials;
}
