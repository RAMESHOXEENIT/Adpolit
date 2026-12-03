import { NextRequest, NextResponse } from "next/server";

import { requirePermission } from "@/lib/auth/guards";
import { writeAuditLog } from "@/lib/audit/logger";
import { MicrosoftAdvertisingClient } from "@/lib/microsoft/ads-client";
import { exchangeMicrosoftCode } from "@/lib/microsoft/oauth";
import { encrypt } from "@/lib/security/credentials";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/config/env";
import { getMicrosoftUserCredentials } from "@/lib/microsoft/user-credentials";

const STATE_COOKIE = "microsoft_oauth_state";
const STATE_COOKIE_PATH = "/api/auth/microsoft/callback";

export async function GET(request: NextRequest) {
  const { user, organizationId } = await requirePermission("connections:connect");
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const oauthError = searchParams.get("error");
  if (oauthError) return redirectWithError(origin, "microsoft_access_denied");
  if (!code || !state) return redirectWithError(origin, "microsoft_oauth_failed");

  const expectedState = request.cookies.get(STATE_COOKIE)?.value;
  if (expectedState !== `${user.id}.${organizationId}.${state}`) {
    return redirectWithError(origin, "state_mismatch");
  }

  try {
    const userCredentials = await getMicrosoftUserCredentials(user.id);
    if (!userCredentials) return redirectWithError(origin, "microsoft_not_configured");
    const tokens = await exchangeMicrosoftCode(code, userCredentials);
    if (!tokens.refresh_token) {
      throw new Error("Microsoft did not return a refresh token. Reconnect and grant offline access.");
    }
    const client = new MicrosoftAdvertisingClient({
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      client_id: userCredentials.clientId,
      client_secret: userCredentials.clientSecret,
      developer_token: userCredentials.developerToken,
      expires_at: tokens.expires_in ? Date.now() + tokens.expires_in * 1000 : undefined,
    });
    const credentials = await client.getCredentialsWithCustomerId();
    const admin = createAdminClient();
    const { error } = await admin.from("ad_connections").upsert(
      {
        organization_id: organizationId,
        provider: "microsoft",
        provider_account_id: `pending_selection:${user.id}`,
        account_label: "Microsoft Ads (account not selected)",
        status: "connected",
        credentials: { p: encrypt(JSON.stringify(credentials)) },
        connected_by: user.id,
      },
      { onConflict: "organization_id,provider,provider_account_id" }
    );
    if (error) throw error;

    await writeAuditLog({
      organizationId,
      actorUserId: user.id,
      action: "connection.connected",
      entityType: "ad_connection",
      entityId: null,
      metadata: { provider: "microsoft" },
    });

    return redirectTo(`${origin}/connections/microsoft/select`);
  } catch (err) {
    console.error("[microsoft-oauth] callback failed", err);
    return redirectWithError(origin, "microsoft_oauth_failed");
  }
}

function redirectWithError(origin: string, error: string): NextResponse {
  return redirectTo(`${origin}/connections?error=${encodeURIComponent(error)}`);
}

function redirectTo(url: string): NextResponse {
  const response = NextResponse.redirect(url);
  response.cookies.set(STATE_COOKIE, "", {
    httpOnly: true,
    secure: env.isProd,
    sameSite: "lax",
    path: STATE_COOKIE_PATH,
    maxAge: 0,
  });
  return response;
}
