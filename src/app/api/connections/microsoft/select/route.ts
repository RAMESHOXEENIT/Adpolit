import { NextResponse } from "next/server";

import { can, requireOrg } from "@/lib/auth/guards";
import { writeAuditLog } from "@/lib/audit/logger";
import { MicrosoftAdvertisingClient, type MicrosoftAdsCredentials } from "@/lib/microsoft/ads-client";
import { decrypt, encrypt } from "@/lib/security/credentials";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUsage, wouldExceedLimit } from "@/lib/usage/tracker";

export async function POST(request: Request) {
  try {
    const { organizationId, user, role } = await requireOrg();
    if (!can(role, "connections:connect")) {
      return NextResponse.json({ error: "You do not have permission to connect ad accounts" }, { status: 403 });
    }
    const body = (await request.json()) as { connectionId?: string; accountId?: string; label?: string };
    if (
      typeof body.connectionId !== "string" ||
      !body.connectionId ||
      typeof body.accountId !== "string" ||
      !/^\d+$/.test(body.accountId)
    ) {
      return NextResponse.json({ error: "connectionId and accountId required" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: pending, error: pendingError } = await admin
      .from("ad_connections")
      .select("id, credentials")
      .eq("id", body.connectionId)
      .eq("organization_id", organizationId)
      .eq("provider", "microsoft")
      .eq("connected_by", user.id)
      .like("provider_account_id", "pending_selection:%")
      .maybeSingle();
    if (pendingError) throw pendingError;
    if (!pending) return NextResponse.json({ error: "Pending Microsoft Ads connection not found" }, { status: 404 });
    const usage = await getUsage(organizationId);
    if (wouldExceedLimit(usage, "connectedAccounts")) {
      return NextResponse.json({ error: "Connected account limit reached. Upgrade your plan to connect another account." }, { status: 402 });
    }

    const credentials = parseCredentials(pending.credentials);
    const client = new MicrosoftAdvertisingClient(credentials);
    const accounts = await client.listAccounts();
    const selected = accounts.find((account) => account.id === body.accountId);
    if (!selected) {
      return NextResponse.json({ error: "The selected account is not accessible with this Microsoft login" }, { status: 403 });
    }

    const refreshedCredentials = await client.getCredentialsWithCustomerId();
    const { data, error } = await admin
      .from("ad_connections")
      .update({
        provider_account_id: selected.id,
        account_label: (typeof body.label === "string" ? body.label.trim().slice(0, 200) : "") || selected.name,
        status: "connected",
        credentials: { p: encrypt(JSON.stringify(refreshedCredentials)) },
      })
      .eq("id", pending.id)
      .eq("organization_id", organizationId)
      .eq("provider", "microsoft")
      .eq("connected_by", user.id)
      .like("provider_account_id", "pending_selection:%")
      .select("id")
      .maybeSingle();
    if (error?.code === "23505") {
      return NextResponse.json({ error: "This Microsoft Ads account is already connected to the workspace" }, { status: 409 });
    }
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Pending Microsoft Ads connection not found" }, { status: 404 });

    await writeAuditLog({
      organizationId,
      actorUserId: user.id,
      action: "connection.account_selected",
      entityType: "ad_connection",
      entityId: data.id,
      metadata: { provider: "microsoft", accountId: selected.id },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[microsoft-account-select] failed", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to save Microsoft Ads account selection" },
      { status: 500 }
    );
  }
}

function parseCredentials(value: unknown): MicrosoftAdsCredentials {
  const raw = value as { p?: string } | string | null;
  const envelope = typeof raw === "string" ? raw : raw?.p;
  if (!envelope) throw new Error("Pending Microsoft Ads credentials are malformed");
  return JSON.parse(decrypt(envelope)) as MicrosoftAdsCredentials;
}
