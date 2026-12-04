import { env } from "@/lib/config/env";

export type AdProvider = "google" | "meta" | "microsoft";

const CALLBACK_CONFIGURATION: Record<AdProvider, string> = {
  google: "GOOGLE_ADS_REDIRECT_URI or NEXT_PUBLIC_APP_URL",
  meta: "META_ADS_REDIRECT_URI (or META_REDIRECT_URI) or NEXT_PUBLIC_APP_URL",
  microsoft: "MICROSOFT_ADS_REDIRECT_URI or NEXT_PUBLIC_APP_URL",
};

export function getAdProviderSetup(provider: AdProvider) {
  const missing: string[] = [];
  const redirectUri =
    provider === "google"
      ? env.google.redirectUri
      : provider === "meta"
        ? env.meta.redirectUri
        : env.microsoftAds.redirectUri;
  try {
    const redirect = new URL(redirectUri);
    if (
      env.isProd &&
      (redirect.protocol !== "https:" ||
        redirect.hostname === "localhost" ||
        redirect.hostname === "127.0.0.1")
    ) {
      missing.push(`${CALLBACK_CONFIGURATION[provider]} (public HTTPS callback URL)`);
    }
  } catch {
    missing.push(`${CALLBACK_CONFIGURATION[provider]} (valid callback URL)`);
  }
  return { configured: missing.length === 0, missing };
}
