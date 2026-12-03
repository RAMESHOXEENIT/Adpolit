import { NextResponse } from "next/server";

import { can, requireOrg } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { startSync } from "@/lib/google/sync";
import { startMetaSync } from "@/lib/meta/sync";
import { startMicrosoftSync } from "@/lib/microsoft/sync";
import { withMonitoring } from "@/lib/monitoring";
import { getUsage, recordUsage } from "@/lib/usage/tracker";
import type { SyncType } from "@/lib/google/sync";

/** Module 09 — Trigger a data sync (initial | manual | historical | scheduled). */
export async function POST(request: Request) {
  const { organizationId, user, role } = await requireOrg();
  if (!can(role, "connections:connect")) {
    return NextResponse.json({ error: "You do not have permission to sync ad accounts" }, { status: 403 });
  }

  try {
    const body = (await request.json()) as { connectionId?: unknown; type?: unknown; days?: unknown } | null;
    if (!body || Array.isArray(body) || typeof body !== "object") {
      return NextResponse.json({ error: "A JSON request body is required" }, { status: 400 });
    }
    if (typeof body.connectionId !== "string" || !body.connectionId.trim()) {
      return NextResponse.json({ error: "connectionId required" }, { status: 400 });
    }
    const type = body.type === undefined ? "manual" : isSyncType(body.type) ? body.type : null;
    if (!type) {
      return NextResponse.json({ error: "type must be initial, scheduled, manual, or historical" }, { status: 400 });
    }
    const requestedDays = body.days;
    if (
      requestedDays !== undefined &&
      (typeof requestedDays !== "number" ||
        !Number.isInteger(requestedDays) ||
        requestedDays < 1 ||
        requestedDays > 3650)
    ) {
      return NextResponse.json({ error: "days must be an integer between 1 and 3650" }, { status: 400 });
    }
    const connectionId = body.connectionId;
    const usage = await getUsage(organizationId);
    const days = requestedDays ?? (type === "initial" || type === "historical"
      ? usage.limits.dataHistoryDays
      : undefined);
    if (days !== undefined && days > usage.limits.dataHistoryDays) {
      return NextResponse.json(
        {
          error: `Your ${usage.plan} plan allows up to ${usage.limits.dataHistoryDays} days of sync history.`,
          maxDays: usage.limits.dataHistoryDays,
        },
        { status: 403 },
      );
    }

    const admin = createAdminClient();
    const { data: connection, error: connectionError } = await admin
      .from("ad_connections")
      .select("provider, provider_account_id, connected_by")
      .eq("id", connectionId)
      .eq("organization_id", organizationId)
      .maybeSingle();
    if (connectionError) throw connectionError;
    if (!connection) return NextResponse.json({ error: "Connection not found" }, { status: 404 });
    if (connection.provider_account_id.startsWith("pending_selection:")) {
      return NextResponse.json({ error: "Select an ad account before syncing" }, { status: 400 });
    }
    if (!can(role, "connections:manage") && connection.connected_by !== user.id) {
      return NextResponse.json({ error: "You can only sync accounts you connected" }, { status: 403 });
    }

    const startProviderSync =
      connection.provider === "google"
        ? startSync
        : connection.provider === "meta"
          ? startMetaSync
          : connection.provider === "microsoft"
            ? startMicrosoftSync
            : null;
    if (!startProviderSync) {
      return NextResponse.json({ error: "Unsupported advertising provider" }, { status: 400 });
    }

    const jobId = await withMonitoring("sync.start", () =>
      startProviderSync({
        organizationId,
        connectionId,
        type,
        days,
        actorUserId: user.id,
      })
    );

    await recordUsage({ organizationId, metric: "sync_run" });

    return NextResponse.json({ jobId });
  } catch (err) {
    console.error("[sync] failed to start sync", err);
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

function isSyncType(value: unknown): value is SyncType {
  return value === "initial" || value === "scheduled" || value === "manual" || value === "historical";
}

/** Module 09 — Poll sync status. */
export async function GET(request: Request) {
  const { supabase, organizationId, user, role } = await requireOrg();
  if (!can(role, "connections:connect")) {
    return NextResponse.json({ error: "You do not have permission to view sync status" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const jobId = searchParams.get("jobId");
  if (!jobId) return NextResponse.json({ error: "jobId required" }, { status: 400 });

  const { data, error } = await supabase
    .from("sync_jobs")
    .select("id, connection_id, status, records_synced, error, started_at, finished_at")
    .eq("id", jobId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ job: null });

  if (!can(role, "connections:manage")) {
    const admin = createAdminClient();
    const { data: connection, error: connectionError } = await admin
      .from("ad_connections")
      .select("connected_by")
      .eq("id", data.connection_id)
      .eq("organization_id", organizationId)
      .maybeSingle();
    if (connectionError) return NextResponse.json({ error: connectionError.message }, { status: 500 });
    if (connection?.connected_by !== user.id) return NextResponse.json({ job: null }, { status: 404 });
  }

  return NextResponse.json({ job: data });
}
