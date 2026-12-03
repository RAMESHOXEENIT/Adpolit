import { NextRequest, NextResponse } from "next/server";

import { requirePermission } from "@/lib/auth/guards";
import { exchangeCodeForTokens } from "@/lib/google/oauth";
import { createAdminClient } from "@/lib/supabase/admin";
import { encrypt } from "@/lib/security/credentials";
import { writeAuditLog } from "@/lib/audit/logger";
import { notify } from "@/lib/notifications/service";
import { getUserAdProviderCredentials } from "@/lib/provider-user-credentials";
import { env } from "@/lib/config/env";

const STATE_COOKIE = "google_oauth_state";
const STATE_COOKIE_PATH = "/api/auth/google/callback";

/**
 * Module 07 — Google OAuth callback.
 * Exchanges the code for tokens, encrypts them, and stores them server-side.
 * Tokens are NEVER exposed to the frontend.
 */
export async function GET(request: NextRequest) {
  const { user, organizationId } = await requirePermission("connections:connect");
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const oauthError = searchParams.get("error");

  if (oauthError) {
    return redirectWithError(origin, "google_access_denied");
  }
  if (!code || !state) {
    return redirectWithError(origin, "oauth_failed");
  }

  const savedState = request.cookies.get(STATE_COOKIE)?.value;
  if (savedState !== `${user.id}.${organizationId}.${state}`) {
    return redirectWithError(origin, "state_mismatch");
  }

  try {
    const credentials = await getUserAdProviderCredentials(user.id, "google");
    if (!credentials || !("clientId" in credentials)) {
      return redirectWithError(origin, "google_not_configured");
    }
    const tokens = await exchangeCodeForTokens(code, credentials);
    if (!tokens.refresh_token) {
      return redirectWithError(origin, "google_refresh_token_missing");
    }

    const admin = createAdminClient();
    const savedCredentials = {
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      client_id: credentials.clientId,
      client_secret: credentials.clientSecret,
      developer_token: credentials.developerToken,
      login_customer_id: credentials.loginCustomerId || env.google.loginCustomerId || undefined,
      expires_at: tokens.expires_in ? Date.now() + tokens.expires_in * 1000 : undefined,
    };
    const payload = encrypt(JSON.stringify(savedCredentials));
    const { error: connectionError } = await admin.from("ad_connections").upsert(
      {
        organization_id: organizationId,
        provider: "google",
        provider_account_id: `pending_selection:${user.id}`,
        account_label: "Google Ads (account not selected)",
        status: "connected",
        credentials: { p: payload } as Record<string, unknown>,
        connected_by: user.id,
      },
      { onConflict: "organization_id,provider,provider_account_id" }
    );
    if (connectionError) throw connectionError;

    await writeAuditLog({
      organizationId,
      actorUserId: user.id,
      action: "connection.connected",
      entityType: "ad_connection",
      entityId: null,
      metadata: { provider: "google" },
    });

    await notify({
      organizationId,
      type: "new_recommendation",
      title: "Google Ads connected",
      body: "Select an ad account to start syncing data.",
    });

    return redirectTo(`${origin}/connections/google/select`);
  } catch (err) {
    console.error("[google-oauth] callback failed", err);
    return redirectWithError(origin, "oauth_failed");
  }
}

function redirectWithError(origin: string, error: string): NextResponse {
  return redirectTo(`${origin}/connections?error=${encodeURIComponent(error)}`);
}

function redirectTo(url: string): NextResponse {
  const response = NextResponse.redirect(url);
  response.cookies.set(STATE_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: STATE_COOKIE_PATH,
    maxAge: 0,
  });
  return response;
}
