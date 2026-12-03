import { env } from "@/lib/config/env";
import type { MicrosoftUserCredentials } from "@/lib/microsoft/user-credentials";

const AUTHORITY = "https://login.microsoftonline.com/common/oauth2/v2.0";
const SCOPE = "https://ads.microsoft.com/msads.manage offline_access";

export interface MicrosoftTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
}

export function buildMicrosoftAuthorizationUrl(
  state: string,
  credentials: MicrosoftUserCredentials
): string {
  if (!credentials.clientId) throw new Error("Microsoft Ads OAuth client ID is not configured");
  const url = new URL(`${AUTHORITY}/authorize`);
  url.searchParams.set("client_id", credentials.clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", env.microsoftAds.redirectUri);
  url.searchParams.set("response_mode", "query");
  url.searchParams.set("scope", `openid profile ${SCOPE}`);
  url.searchParams.set("state", state);
  return url.toString();
}

export async function exchangeMicrosoftCode(
  code: string,
  credentials: MicrosoftUserCredentials
): Promise<MicrosoftTokenResponse> {
  return requestMicrosoftToken({
    code,
    grant_type: "authorization_code",
    redirect_uri: env.microsoftAds.redirectUri,
  }, credentials);
}

export async function refreshMicrosoftToken(
  refreshToken: string,
  credentials: Pick<MicrosoftUserCredentials, "clientId" | "clientSecret">
): Promise<MicrosoftTokenResponse> {
  return requestMicrosoftToken({
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  }, credentials);
}

async function requestMicrosoftToken(
  grant: Record<string, string>,
  credentials: Pick<MicrosoftUserCredentials, "clientId" | "clientSecret">
): Promise<MicrosoftTokenResponse> {
  if (!credentials.clientId || !credentials.clientSecret) {
    throw new Error("Microsoft Ads OAuth client credentials are not configured");
  }

  const response = await fetch(`${AUTHORITY}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: credentials.clientId,
      client_secret: credentials.clientSecret,
      scope: SCOPE,
      ...grant,
    }),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`Microsoft Ads token request failed ${response.status}: ${await response.text()}`);
  }
  const result = (await response.json()) as MicrosoftTokenResponse;
  if (!result.access_token) throw new Error("Microsoft identity returned no access token");
  return result;
}
