import { NextRequest, NextResponse } from "next/server";

import { requirePermission } from "@/lib/auth/guards";
import { exchangeMetaCode } from "@/lib/meta/oauth";
import { encrypt } from "@/lib/security/credentials";
import { writeAuditLog } from "@/lib/audit/logger";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUserAdProviderCredentials } from "@/lib/provider-user-credentials";

const STATE_COOKIE = "meta_oauth_state";
const STATE_COOKIE_PATH = "/api/auth/meta/callback";

/** Module 27 — Meta OAuth callback: verify state and store an encrypted token. */
export async function GET(request: NextRequest) {
  const { user, organizationId } = await requirePermission("connections:connect");
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const oauthError = searchParams.get("error");

  if (oauthError) return redirectWithError(origin, "meta_access_denied");
  if (!code || !state) return redirectWithError(origin, "meta_oauth_failed");

  const expectedState = request.cookies.get(STATE_COOKIE)?.value;
  const separator = expectedState?.indexOf(".") ?? -1;
  const stateUserId = separator >= 0 ? expectedState?.slice(0, separator) : null;
  const stateValue = separator >= 0 ? expectedState?.slice(separator + 1) : null;
  if (stateUserId !== user.id || stateValue !== state) {
    return redirectWithError(origin, "state_mismatch");
  }

  try {
    const credentials = await getUserAdProviderCredentials(user.id, "meta");
    if (!credentials || !("appId" in credentials)) {
      return redirectWithError(origin, "meta_not_configured");
    }
    const tokens = await exchangeMetaCode(code, credentials);
    const payload = encrypt(
      JSON.stringify({
        access_token: tokens.access_token,
        expires_at: tokens.expires_in ? Date.now() + tokens.expires_in * 1000 : undefined,
      })
    );

    const admin = createAdminClient();
    const { error: connectionError } = await admin.from("ad_connections").upsert(
      {
        organization_id: organizationId,
        provider: "meta",
        provider_account_id: `pending_selection:${user.id}`,
        account_label: "Meta Ads (account not selected)",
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
      metadata: { provider: "meta" },
    });

    return redirectTo(`${origin}/connections/meta/select`, true);
  } catch (err) {
    console.error("[meta-oauth] callback failed", err);
    return redirectWithError(origin, "meta_oauth_failed");
  }
}

function redirectWithError(origin: string, error: string): NextResponse {
  return redirectTo(`${origin}/connections?error=${encodeURIComponent(error)}`, true);
}

function redirectTo(url: string, clearState: boolean): NextResponse {
  const response = NextResponse.redirect(url);
  if (clearState) {
    response.cookies.set(STATE_COOKIE, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: STATE_COOKIE_PATH,
      maxAge: 0,
    });
  }
  return response;
}
