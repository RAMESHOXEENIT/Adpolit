import { env } from "@/lib/config/env";

export type AdProvider = "google" | "meta" | "microsoft";

const PROVIDER_ENV_VARS: Record<AdProvider, { name: string; configured: boolean }[]> = {
  google: [],
  meta: [],
  microsoft: [
    { name: "MICROSOFT_ADS_REDIRECT_URI", configured: Boolean(env.microsoftAds.redirectUri) },
  ],
};

export function getAdProviderSetup(provider: AdProvider) {
  const missing = PROVIDER_ENV_VARS[provider]
    .filter((variable) => !variable.configured)
    .map((variable) => variable.name);
  const redirectUri =
    provider === "google"
      ? env.google.redirectUri
      : provider === "meta"
        ? env.meta.redirectUri
        : env.microsoftAds.redirectUri;
  const redirectVariable =
    provider === "google"
        ? "GOOGLE_ADS_REDIRECT_URI"
        : provider === "meta"
          ? "META_REDIRECT_URI"
          : "MICROSOFT_ADS_REDIRECT_URI";
  try {
    const redirect = new URL(redirectUri);
    if (
      env.isProd &&
      (redirect.protocol !== "https:" ||
        redirect.hostname === "localhost" ||
        redirect.hostname === "127.0.0.1")
    ) {
      missing.push(`${redirectVariable} (public HTTPS callback URL)`);
    }
  } catch {
    missing.push(`${redirectVariable} (valid callback URL)`);
  }
  return { configured: missing.length === 0, missing };
}
