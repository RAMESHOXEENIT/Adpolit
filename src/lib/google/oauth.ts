import { env } from "@/lib/config/env";
import type { UserGoogleAdsCredentials } from "@/lib/provider-user-credentials";

/**
 * Module 07 — Google OAuth
 *
 * Flow:
 *   Connect Google Ads → Google login → permission screen → authorization
 *   → redirect back to /api/auth/google/callback → save encrypted credentials
 *
 * Scopes: oauth2 for account discovery + google.ads for the Ads API.
 */

const SCOPES = [
  "https://www.googleapis.com/auth/adwords",
  "openid",
  "email",
  "profile",
].join(" ");

export function buildAuthorizationUrl(state: string, credentials: UserGoogleAdsCredentials): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", credentials.clientId);
  url.searchParams.set("redirect_uri", env.google.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", SCOPES);
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("state", state);
  return url.toString();
}

export interface GoogleTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  id_token?: string;
  scope?: string;
}

/** Exchange the authorization code for tokens (server-side only). */
export async function exchangeCodeForTokens(
  code: string,
  credentials: UserGoogleAdsCredentials
): Promise<GoogleTokenResponse> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: credentials.clientId,
      client_secret: credentials.clientSecret,
      redirect_uri: env.google.redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) {
    throw new Error(`Google token exchange failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as GoogleTokenResponse;
}

/** Refresh an expired access token using the stored refresh token. */
export async function refreshAccessToken(
  refreshToken: string,
  credentials: Pick<UserGoogleAdsCredentials, "clientId" | "clientSecret">
): Promise<GoogleTokenResponse> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: credentials.clientId,
      client_secret: credentials.clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) {
    throw new Error(`Google token refresh failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as GoogleTokenResponse;
}
