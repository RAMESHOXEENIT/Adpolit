/**
 * Module 41 — Controlled Advertising Actions (final stage)
 *
 * Flow (mandatory, in order):
 *   AI → Recommendation → Risk Check → Human Approval → Advertising API
 *        → Verify Change → Audit Log
 *
 * The AI never executes changes. A separate owner approval and explicit
 * execution request are required; v1 supports campaign pause/resume only on
 * Google and Meta, with Meta ads_management permission verified at execution.
 */

import type { AdAction, AdActionType, Severity } from "@/types/database";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { decrypt } from "@/lib/security/credentials";
import { GoogleAdsClient, type GoogleAdsCredentials } from "@/lib/google/ads-client";
import { MetaMarketingClient } from "@/lib/meta/marketing-client";
import { parseMetaCredentials } from "@/lib/meta/credentials";
import { writeAuditLog } from "@/lib/audit/logger";

export interface ActionPayload {
  campaign_external_id: string;
  provider: "google" | "meta";
  budget?: number;
  bid?: number;
  notes?: string;
}

/** Simple risk check: spend-affecting changes are higher risk. */
export function assessRisk(type: AdActionType, payload: ActionPayload): Severity {
  if (type === "change_budget" && (payload.budget ?? 0) >= 100) return "critical";
  if (type === "change_budget" || type === "change_bid") return "warning";
  if (type === "modify_targeting") return "warning";
  return "info";
}

export async function proposeAction(opts: {
  organizationId: string;
  connectionId: string;
  campaignId: string;
  actionType: AdActionType;
  payload: ActionPayload;
  requestedBy: string;
}): Promise<AdAction> {
  const supabase = await createClient();
  const risk = assessRisk(opts.actionType, opts.payload);

  const { data, error } = await supabase
    .from("ad_actions")
    .insert({
      organization_id: opts.organizationId,
      connection_id: opts.connectionId,
      campaign_id: opts.campaignId,
      action_type: opts.actionType,
      payload: opts.payload as unknown as Record<string, unknown>,
      risk,
      status: "pending_approval",
      requested_by: opts.requestedBy,
    })
    .select("*")
    .single();
  if (error || !data) throw new Error(`Failed to create ad action: ${error?.message ?? "No row returned"}`);

  await writeAuditLog({
    organizationId: opts.organizationId,
    actorUserId: opts.requestedBy,
    action: "ad_action.proposed",
    entityType: "ad_action",
    entityId: data.id,
    metadata: { actionType: opts.actionType, risk },
  });

  return data as AdAction;
}

/**
 * Human approval gate. Only an owner/admin may approve (enforced by caller
 * via requirePermission("actions:approve")).
 */
export async function approveAction(
  organizationId: string,
  actionId: string,
  approvedBy: string
): Promise<void> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ad_actions")
    .update({ status: "approved", approved_by: approvedBy })
    .eq("organization_id", organizationId)
    .eq("id", actionId)
    .eq("status", "pending_approval")
    .select("id")
    .maybeSingle();
  if (error) throw new Error(`Failed to approve ad action: ${error.message}`);
  if (!data) throw new Error("Ad action is not awaiting approval");

  await writeAuditLog({
    organizationId,
    actorUserId: approvedBy,
    action: "ad_action.approved",
    entityType: "ad_action",
    entityId: actionId,
    metadata: {},
  });
}

export async function rejectAction(
  organizationId: string,
  actionId: string,
  rejectedBy: string
): Promise<void> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ad_actions")
    .update({ status: "rejected", approved_by: rejectedBy })
    .eq("organization_id", organizationId)
    .eq("id", actionId)
    .eq("status", "pending_approval")
    .select("id")
    .maybeSingle();
  if (error) throw new Error(`Failed to reject ad action: ${error.message}`);
  if (!data) throw new Error("Ad action is not awaiting approval");

  await writeAuditLog({
    organizationId,
    actorUserId: rejectedBy,
    action: "ad_action.rejected",
    entityType: "ad_action",
    entityId: actionId,
    metadata: {},
  });
}

export async function executeApprovedAction(
  organizationId: string,
  actionId: string,
  executedBy: string
): Promise<void> {
  const admin = createAdminClient();
  const { data: action, error: actionError } = await admin
    .from("ad_actions")
    .select("id, connection_id, campaign_id, action_type, payload, status")
    .eq("organization_id", organizationId)
    .eq("id", actionId)
    .maybeSingle();
  if (actionError) throw new Error(`Failed to load ad action: ${actionError.message}`);
  if (!action) throw new Error("Ad action not found");
  if (action.status !== "approved") throw new Error("Ad action must be approved before execution");
  if (action.action_type !== "pause_campaign" && action.action_type !== "enable_campaign") {
    throw new Error("Only pause and enable campaign actions can currently be executed");
  }

  const [{ data: campaign, error: campaignError }, { data: connection, error: connectionError }] =
    await Promise.all([
      admin
        .from("campaigns")
        .select("id, connection_id, external_id, provider, status")
        .eq("organization_id", organizationId)
        .eq("id", action.campaign_id)
        .eq("connection_id", action.connection_id)
        .maybeSingle(),
      admin
        .from("ad_connections")
        .select("id, provider, provider_account_id, status, credentials")
        .eq("organization_id", organizationId)
        .eq("id", action.connection_id)
        .maybeSingle(),
    ]);
  if (campaignError) throw new Error(`Failed to load action campaign: ${campaignError.message}`);
  if (connectionError) throw new Error(`Failed to load action connection: ${connectionError.message}`);
  if (!campaign || !connection) throw new Error("The campaign or ad connection no longer exists");
  if (connection.status !== "connected" || connection.provider_account_id.startsWith("pending_selection:")) {
    throw new Error("The advertising connection is not active");
  }
  if (campaign.provider !== connection.provider) throw new Error("Campaign provider does not match its connection");
  if (connection.provider !== "google" && connection.provider !== "meta") {
    throw new Error("Campaign actions are currently supported only for Google and Meta Ads");
  }

  const payload = action.payload as unknown as ActionPayload;
  if (payload.provider !== connection.provider || payload.campaign_external_id !== campaign.external_id) {
    throw new Error("Action payload no longer matches the connected campaign");
  }

  const { data: claim, error: claimError } = await admin
    .from("ad_actions")
    .update({ status: "executing" })
    .eq("organization_id", organizationId)
    .eq("id", actionId)
    .eq("status", "approved")
    .select("id")
    .maybeSingle();
  if (claimError) throw new Error(`Failed to claim approved action: ${claimError.message}`);
  if (!claim) throw new Error("This approved action is already being executed or has changed state");

  try {
    let previousStatus: string;
    let actualStatus: string;
    let desiredStatus: string;
    if (connection.provider === "google") {
      const desired: "ENABLED" | "PAUSED" = action.action_type === "pause_campaign" ? "PAUSED" : "ENABLED";
      desiredStatus = desired;
      const client = new GoogleAdsClient(readGoogleCredentials(connection.credentials));
      previousStatus = await client.getCampaignStatus(connection.provider_account_id, campaign.external_id);
      if (previousStatus !== desired) {
        await client.updateCampaignStatus(connection.provider_account_id, campaign.external_id, desired);
      }
      actualStatus = await client.getCampaignStatus(connection.provider_account_id, campaign.external_id);
    } else {
      const desired: "ACTIVE" | "PAUSED" = action.action_type === "pause_campaign" ? "PAUSED" : "ACTIVE";
      desiredStatus = desired;
      const credentials = parseMetaCredentials(connection.credentials);
      const client = new MetaMarketingClient(credentials.access_token, credentials.expires_at);
      await client.requirePermission("ads_management");
      previousStatus = await client.getCampaignStatus(campaign.external_id);
      if (previousStatus !== desired) await client.updateCampaignStatus(campaign.external_id, desired);
      actualStatus = await client.getCampaignStatus(campaign.external_id);
    }
    if (actualStatus !== desiredStatus) {
      throw new Error(`Provider verification failed: expected ${desiredStatus}, received ${actualStatus}`);
    }

    const normalizedStatus = desiredStatus === "PAUSED" ? "paused" : "enabled";
    const { data: updatedCampaign, error: campaignUpdateError } = await admin
      .from("campaigns")
      .update({ status: normalizedStatus })
      .eq("organization_id", organizationId)
      .eq("connection_id", connection.id)
      .eq("id", campaign.id)
      .select("id")
      .maybeSingle();
    if (campaignUpdateError || !updatedCampaign) {
      throw new Error(
        `Campaign change verified but local campaign status failed to update: ${campaignUpdateError?.message ?? "Campaign record no longer exists"}`
      );
    }

    if (previousStatus !== desiredStatus) {
      const { error: changeError } = await admin.from("campaign_changes").insert({
        organization_id: organizationId,
        campaign_id: campaign.id,
        provider: connection.provider,
        field: "status",
        old_value: previousStatus,
        new_value: actualStatus,
        change_type: "changed",
        changed_by: executedBy,
        detected_at: new Date().toISOString(),
      });
      if (changeError) throw new Error(`Campaign changed but change history failed to save: ${changeError.message}`);
    }

    const { error: finishError } = await admin
      .from("ad_actions")
      .update({ status: "verified", executed_at: new Date().toISOString() })
      .eq("organization_id", organizationId)
      .eq("id", actionId)
      .eq("status", "executing");
    if (finishError) throw new Error(`Campaign change verified but action status failed to save: ${finishError.message}`);

    await writeAuditLog({
      organizationId,
      actorUserId: executedBy,
      action: "ad_action.verified",
      entityType: "ad_action",
      entityId: actionId,
      metadata: { provider: connection.provider, campaignId: campaign.external_id, status: actualStatus },
    });
  } catch (err) {
    const { error: failError } = await admin
      .from("ad_actions")
      .update({ status: "failed" })
      .eq("organization_id", organizationId)
      .eq("id", actionId)
      .eq("status", "executing");
    if (failError) {
      throw new Error(`${String(err)}; failed to persist the failed action status: ${failError.message}`);
    }
    await writeAuditLog({
      organizationId,
      actorUserId: executedBy,
      action: "ad_action.failed",
      entityType: "ad_action",
      entityId: actionId,
      metadata: { error: String(err) },
    });
    throw err;
  }
}

function readGoogleCredentials(value: unknown): GoogleAdsCredentials {
  const raw = value as { p?: string } | string | null;
  const envelope = typeof raw === "string" ? raw : raw?.p;
  if (!envelope) throw new Error("Missing encrypted Google Ads credentials");
  return JSON.parse(decrypt(envelope)) as GoogleAdsCredentials;
}
