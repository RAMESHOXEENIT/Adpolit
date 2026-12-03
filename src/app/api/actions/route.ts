import { NextResponse } from "next/server";

import { requireOrg, requirePermission } from "@/lib/auth/guards";
import { FEATURES } from "@/lib/config/features";
import { proposeAction, type ActionPayload } from "@/lib/actions/controller";
import type { AdActionType } from "@/types/database";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const EXECUTABLE_ACTIONS = new Set<AdActionType>(["pause_campaign", "enable_campaign"]);

export async function GET() {
  if (!FEATURES.adActions) return NextResponse.json({ error: "Ad actions are not enabled" }, { status: 404 });
  const { supabase, organizationId } = await requireOrg();
  const { data, error } = await supabase
    .from("ad_actions")
    .select("*, campaigns(name, external_id), ad_connections(account_label, provider)")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ actions: data ?? [] });
}

export async function POST(request: Request) {
  if (!FEATURES.adActions) return NextResponse.json({ error: "Ad actions are not enabled" }, { status: 404 });
  const { organizationId, user } = await requirePermission("actions:propose");
  let body: { campaignId?: string; actionType?: string; notes?: string };
  try {
    body = (await request.json()) as { campaignId?: string; actionType?: string; notes?: string };
  } catch {
    return NextResponse.json({ error: "A valid JSON request body is required" }, { status: 400 });
  }
  if (
    typeof body.campaignId !== "string" ||
    !body.campaignId ||
    !EXECUTABLE_ACTIONS.has(body.actionType as AdActionType)
  ) {
    return NextResponse.json({ error: "A campaign and supported action type are required" }, { status: 400 });
  }
  const notes = body.notes?.trim();
  if (notes && notes.length > 1000) return NextResponse.json({ error: "Notes must be 1000 characters or fewer" }, { status: 400 });

  const supabase = await createClient();
  const { data: campaign, error: campaignError } = await supabase
    .from("campaigns")
    .select("id, connection_id, external_id, provider")
    .eq("organization_id", organizationId)
    .eq("id", body.campaignId)
    .maybeSingle();
  if (campaignError) return NextResponse.json({ error: campaignError.message }, { status: 500 });
  if (!campaign) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  if (campaign.provider !== "google" && campaign.provider !== "meta") {
    return NextResponse.json(
      { error: "Campaign actions are currently supported only for Google and Meta Ads" },
      { status: 400 }
    );
  }
  const { data: connection, error: connectionError } = await createAdminClient()
    .from("ad_connections")
    .select("id, status")
    .eq("organization_id", organizationId)
    .eq("id", campaign.connection_id)
    .maybeSingle();
  if (connectionError) return NextResponse.json({ error: connectionError.message }, { status: 500 });
  if (!connection || connection.status !== "connected") {
    return NextResponse.json({ error: "The campaign's ad connection is not active" }, { status: 409 });
  }

  const payload: ActionPayload = {
    campaign_external_id: campaign.external_id,
    provider: campaign.provider,
    ...(notes ? { notes } : {}),
  };
  try {
    const action = await proposeAction({
      organizationId,
      connectionId: connection.id,
      campaignId: campaign.id,
      actionType: body.actionType as AdActionType,
      payload,
      requestedBy: user.id,
    });
    return NextResponse.json({ action }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
