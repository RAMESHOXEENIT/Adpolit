import { env } from "@/lib/config/env";
import type { UserMetaAdsCredentials } from "@/lib/provider-user-credentials";

/**
 * Module 27 — Meta OAuth
 *
 * Flow:
 *   Connect Meta Ads → Meta authorization → permissions granted
 *   → access token → save (encrypted) → select ad account
 *
 * Requests read access for sync and ads_management for approved campaign
 * pause/enable actions.
 */

const SCOPES = "ads_read,ads_management";
const API_VERSION = "v26.0";

export function buildMetaAuthorizationUrl(state: string, credentials: UserMetaAdsCredentials): string {
  const url = new URL(`https://www.facebook.com/${API_VERSION}/dialog/oauth`);
  url.searchParams.set("client_id", credentials.appId);
  url.searchParams.set("redirect_uri", env.meta.redirectUri);
  url.searchParams.set("scope", SCOPES);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", state);
  return url.toString();
}

export interface MetaTokenResponse {
  access_token: string;
  token_type: string;
  expires_in?: number;
}

/** Exchange the Meta callback code for a long-lived user token (server-side). */
export async function exchangeMetaCode(
  code: string,
  credentials: UserMetaAdsCredentials
): Promise<MetaTokenResponse> {
  const url = new URL(`https://graph.facebook.com/${API_VERSION}/oauth/access_token`);
  url.searchParams.set("client_id", credentials.appId);
  url.searchParams.set("redirect_uri", env.meta.redirectUri);
  url.searchParams.set("client_secret", credentials.appSecret);
  url.searchParams.set("code", code);

  const tokenRes = await fetch(url.toString(), { cache: "no-store" });
  if (!tokenRes.ok) {
    throw new Error(`Meta token exchange failed: ${tokenRes.status} ${await tokenRes.text()}`);
  }
  const shortLived = (await tokenRes.json()) as MetaTokenResponse;

  // Upgrade to a long-lived token for storage.
  const longLivedUrl = new URL(`https://graph.facebook.com/${API_VERSION}/oauth/access_token`);
  longLivedUrl.searchParams.set("grant_type", "fb_exchange_token");
  longLivedUrl.searchParams.set("client_id", credentials.appId);
  longLivedUrl.searchParams.set("client_secret", credentials.appSecret);
  longLivedUrl.searchParams.set("fb_exchange_token", shortLived.access_token);
  const longRes = await fetch(longLivedUrl.toString(), { cache: "no-store" });
  if (!longRes.ok) {
    throw new Error(`Meta long-lived token exchange failed: ${longRes.status} ${await longRes.text()}`);
  }
  return (await longRes.json()) as MetaTokenResponse;
}
