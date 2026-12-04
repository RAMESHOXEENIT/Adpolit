/**
 * Module 01 — Project Setup / Environment configuration
 * Central, typed access to environment variables. Server-only secrets are
 * never prefixed with NEXT_PUBLIC_ so they cannot reach the browser bundle.
 */

function required(name: string, fallback?: string): string {
  const raw = process.env[name] ?? fallback;
  const value = typeof raw === "string" ? raw.trim() : raw;
  if (!value) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(`Missing required environment variable: ${name}`);
    }
    // Dev: warn loudly — empty NEXT_PUBLIC_ values are inlined into the
    // client bundle and will crash supabase-js with a generic error.
    console.warn(
      `[env] Missing ${name}. Add it to .env.local and restart the dev server ` +
        `(NEXT_PUBLIC_ variables are inlined at compile time).`
    );
    return "";
  }
  return value;
}

const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";

function callbackUrl(names: string[], pathname: string): string {
  const override = names
    .map((name) => process.env[name]?.trim())
    .find((value) => Boolean(value));
  return override || new URL(pathname, appUrl).toString();
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  isProd: process.env.NODE_ENV === "production",

  app: {
    url: appUrl,
  },

  supabase: {
    url: required("NEXT_PUBLIC_SUPABASE_URL"),
    anonKey: required("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    serviceRoleKey: required("SUPABASE_SERVICE_ROLE_KEY"),
  },

  crypto: {
    credentialsKey: required("CREDENTIALS_ENCRYPTION_KEY"),
  },

  google: {
    loginCustomerId: process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID ?? "",
    redirectUri: callbackUrl(["GOOGLE_ADS_REDIRECT_URI"], "/api/auth/google/callback"),
  },

  meta: {
    redirectUri: callbackUrl(
      ["META_ADS_REDIRECT_URI", "META_REDIRECT_URI"],
      "/api/auth/meta/callback"
    ),
  },

  microsoftAds: {
    redirectUri: callbackUrl(
      ["MICROSOFT_ADS_REDIRECT_URI"],
      "/api/auth/microsoft/callback"
    ),
  },

  ai: {
    provider: process.env.AI_PROVIDER ?? "openai",
    // Platform admin's encrypted OpenAI key takes precedence when configured.
    apiKey: process.env.AI_API_KEY?.trim() ?? "",
    model: process.env.AI_MODEL ?? "gpt-4o",
    maxTokens: Number(process.env.AI_MAX_TOKENS ?? 2000),
  },

  stripe: {
    // Stripe credentials are saved via Platform admin → Plans & pricing and
    // stored encrypted in platform_payment_gateways. These env vars are only
    // fallbacks — they are not required at build time.
    secretKey: process.env.STRIPE_SECRET_KEY?.trim() ?? "",
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "",
    priceIdPro: process.env.STRIPE_PRICE_ID_PRO?.trim() ?? "",
    priceIdAgency: process.env.STRIPE_PRICE_ID_AGENCY?.trim() ?? "",
    /**
     * Stripe Connect application used for one-click OAuth onboarding from
     * Platform admin → Plans & pricing. Create the app in the Stripe
     * Dashboard → Settings → Connect, and set its redirect URI to
     * `<NEXT_PUBLIC_APP_URL>/api/admin/billing/gateways/connect/callback`.
     */
    connectClientId: process.env.STRIPE_CONNECT_CLIENT_ID?.trim() ?? "",
    connectClientSecret: process.env.STRIPE_CONNECT_CLIENT_SECRET?.trim() ?? "",
  },
} as const;
