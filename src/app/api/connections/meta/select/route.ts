import { NextResponse } from "next/server";

import { can, requireOrg } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseMetaCredentials } from "@/lib/meta/credentials";
import { MetaMarketingClient } from "@/lib/meta/marketing-client";
import { writeAuditLog } from "@/lib/audit/logger";
import { getUsage, wouldExceedLimit } from "@/lib/usage/tracker";

/** Module 27 — persist a Meta ad account after verifying it is token-accessible. */
export async function POST(request: Request) {
  try {
    const { organizationId, user, role } = await requireOrg();
    if (!can(role, "connections:connect")) {
      return NextResponse.json({ error: "You do not have permission to connect ad accounts" }, { status: 403 });
    }
    const body = (await request.json()) as {
      connectionId?: string;
      accountId?: string;
      label?: string;
    };
    if (
      typeof body.connectionId !== "string" ||
      !body.connectionId ||
      typeof body.accountId !== "string" ||
      !body.accountId
    ) {
      return NextResponse.json({ error: "connectionId and accountId required" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: connection, error: connectionError } = await admin
      .from("ad_connections")
      .select("id, credentials")
      .eq("id", body.connectionId)
      .eq("organization_id", organizationId)
      .eq("provider", "meta")
      .eq("connected_by", user.id)
      .like("provider_account_id", "pending_selection:%")
      .maybeSingle();
    if (connectionError) throw connectionError;
    if (!connection) return NextResponse.json({ error: "Meta connection not found" }, { status: 404 });
    const usage = await getUsage(organizationId);
    if (wouldExceedLimit(usage, "connectedAccounts")) {
      return NextResponse.json({ error: "Connected account limit reached. Upgrade your plan to connect another account." }, { status: 402 });
    }

    const credentials = parseMetaCredentials(connection.credentials);
    const accounts = await new MetaMarketingClient(credentials.access_token).listAdAccounts();
    const selected = accounts.find((account) => account.id === body.accountId);
    if (!selected) {
      return NextResponse.json({ error: "The selected account is not accessible with this Meta login" }, { status: 403 });
    }

    const { error: updateError } = await admin
      .from("ad_connections")
      .update({
        provider_account_id: selected.id,
        account_label:
          (typeof body.label === "string" ? body.label.trim().slice(0, 200) : "") || selected.name,
        status: "connected",
      })
      .eq("id", connection.id)
      .eq("organization_id", organizationId)
      .eq("provider", "meta")
      .eq("connected_by", user.id)
      .like("provider_account_id", "pending_selection:%");
    if (updateError) {
      if (updateError.code === "23505") {
        return NextResponse.json({ error: "This Meta account is already connected to the workspace" }, { status: 409 });
      }
      throw updateError;
    }

    await writeAuditLog({
      organizationId,
      actorUserId: user.id,
      action: "connection.account_selected",
      entityType: "ad_connection",
      entityId: connection.id,
      metadata: { provider: "meta", accountId: selected.id },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[meta-account-select] failed", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to save Meta account selection" },
      { status: 500 }
    );
  }
}
