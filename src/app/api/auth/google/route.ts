import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";

import { requirePermission } from "@/lib/auth/guards";
import { buildAuthorizationUrl } from "@/lib/google/oauth";
import { env } from "@/lib/config/env";
import {
  getUserAdProviderCredentials,
  type UserGoogleAdsCredentials,
} from "@/lib/provider-user-credentials";

const STATE_COOKIE = "google_oauth_state";
const STATE_COOKIE_PATH = "/api/auth/google/callback";

/**
 * Module 07 — Google OAuth: start the flow.
 * "Connect Google Ads" → Google login → permission screen → redirect back.
 * The state token binds the callback to the current session (CSRF protection).
 */
export async function GET(request: Request) {
  const { user, organizationId } = await requirePermission("connections:connect");
  const credentials = await getUserAdProviderCredentials(user.id, "google");
  if (!credentials || !("clientId" in credentials)) {
    return NextResponse.redirect(new URL("/connections?error=google_not_configured", request.url));
  }
  const state = randomBytes(32).toString("base64url");

  const url = buildAuthorizationUrl(state, credentials as UserGoogleAdsCredentials);
  const response = NextResponse.redirect(url);
  response.cookies.set(STATE_COOKIE, `${user.id}.${organizationId}.${state}`, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: "lax",
    path: STATE_COOKIE_PATH,
    maxAge: 600,
  });
  return response;
}
