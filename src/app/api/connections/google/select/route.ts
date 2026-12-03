import { NextResponse } from "next/server";

import { can, requireOrg } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { decrypt } from "@/lib/security/credentials";
import { GoogleAdsClient, type GoogleAdsCredentials } from "@/lib/google/ads-client";
import { writeAuditLog } from "@/lib/audit/logger";
import { getUsage, wouldExceedLimit } from "@/lib/usage/tracker";

/** Module 08 — persist the selected Google Ads account on the connection. */
export async function POST(request: Request) {
  try {
    const { organizationId, user, role } = await requireOrg();
    if (!can(role, "connections:connect")) {
      return NextResponse.json({ error: "You do not have permission to connect ad accounts" }, { status: 403 });
    }
    const body = (await request.json()) as {
      connectionId?: string;
      customerId?: string;
      label?: string;
    };

    if (
      typeof body.connectionId !== "string" ||
      !body.connectionId ||
      typeof body.customerId !== "string" ||
      !/^\d{1,20}$/.test(body.customerId)
    ) {
      return NextResponse.json({ error: "connectionId and customerId required" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: pending, error: pendingError } = await admin
      .from("ad_connections")
      .select("id, credentials")
      .eq("id", body.connectionId)
      .eq("organization_id", organizationId)
      .eq("provider", "google")
      .eq("connected_by", user.id)
      .like("provider_account_id", "pending_selection:%")
      .maybeSingle();

    if (pendingError) throw pendingError;
    if (!pending) return NextResponse.json({ error: "Pending Google connection not found" }, { status: 404 });
    const usage = await getUsage(organizationId);
    if (wouldExceedLimit(usage, "connectedAccounts")) {
      return NextResponse.json({ error: "Connected account limit reached. Upgrade your plan to connect another account." }, { status: 402 });
    }

    const raw = pending.credentials as { p?: string } | string | null;
    const envelope = typeof raw === "string" ? raw : raw?.p;
    if (!envelope) throw new Error("Pending Google credentials are malformed");
    const credentials = JSON.parse(decrypt(envelope)) as GoogleAdsCredentials;
    const availableAccounts = await new GoogleAdsClient(credentials).listAccessibleCustomers();
    const selected = availableAccounts.find((account) => account.id === body.customerId);
    if (!selected) {
      return NextResponse.json({ error: "The selected account is not accessible with this Google login" }, { status: 403 });
    }

    const { data, error } = await admin
      .from("ad_connections")
      .update({
        provider_account_id: selected.id,
        account_label: (typeof body.label === "string" ? body.label.trim().slice(0, 200) : "") || selected.name || `Google Ads ${selected.id}`,
        status: "connected",
      })
      .eq("id", pending.id)
      .eq("organization_id", organizationId)
      .eq("provider", "google")
      .eq("connected_by", user.id)
      .like("provider_account_id", "pending_selection:%")
      .select("id")
      .maybeSingle();

    if (error?.code === "23505") {
      return NextResponse.json({ error: "This Google Ads account is already connected to the workspace" }, { status: 409 });
    }
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Pending Google connection not found" }, { status: 404 });

    await writeAuditLog({
      organizationId,
      actorUserId: user.id,
      action: "connection.account_selected",
      entityType: "ad_connection",
      entityId: data.id,
      metadata: { customerId: selected.id },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[google-account-select] failed", err);
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
