import { decrypt, encrypt } from "@/lib/security/credentials";
import { createAdminClient } from "@/lib/supabase/admin";

export const PAYMENT_GATEWAYS = ["stripe", "razorpay", "paypal", "cashfree", "payu"] as const;
export type PaymentGateway = (typeof PAYMENT_GATEWAYS)[number];

export type GatewayCredentials = Record<string, string>;

const REQUIRED_CREDENTIALS: Record<PaymentGateway, readonly string[]> = {
  stripe: ["secretKey", "webhookSecret"],
  razorpay: ["keyId", "keySecret", "webhookSecret"],
  paypal: ["clientId", "clientSecret", "webhookId"],
  cashfree: ["appId", "secretKey", "webhookSecret"],
  payu: ["merchantKey", "salt"],
};

export function isPaymentGateway(value: unknown): value is PaymentGateway {
  return typeof value === "string" && PAYMENT_GATEWAYS.includes(value as PaymentGateway);
}

export async function listPaymentGateways() {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("platform_payment_gateways")
    .select("gateway, enabled, environment");
  if (error && error.code !== "PGRST205") {
    throw new Error(`Unable to load payment gateways: ${error.message}`);
  }
  const configured = new Map((data ?? []).map((row) => [row.gateway, row]));
  return PAYMENT_GATEWAYS.map((gateway) => {
    const row = configured.get(gateway);
    return {
      gateway,
      enabled: row?.enabled ?? false,
      configured: Boolean(row),
      environment: row?.environment ?? "test",
    };
  });
}

export async function getPaymentGatewayCredentials(gateway: PaymentGateway) {
  const configured = await getSavedPaymentGateway(gateway);
  if (!configured) throw new Error(`${gateway} credentials are not configured.`);
  if (!configured.enabled) throw new Error(`${gateway} is not enabled for checkout.`);
  return configured;
}

export async function getSavedPaymentGateway(gateway: PaymentGateway) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("platform_payment_gateways")
    .select("enabled, environment, credentials_encrypted")
    .eq("gateway", gateway)
    .maybeSingle();
  if (error?.code === "PGRST205") return null;
  if (error) throw new Error(`Unable to load ${gateway} settings: ${error.message}`);
  if (!data) return null;

  let credentials: GatewayCredentials;
  try {
    credentials = JSON.parse(decrypt(data.credentials_encrypted)) as GatewayCredentials;
  } catch (error) {
    // Decryption failed — likely the encryption key was rotated. Remove the
    // unreadable row so it can be re-saved with the current key instead of
    // crashing every time this gateway is loaded.
    console.error(`Unable to decrypt ${gateway} credentials — removing stale row.`, error);
    await admin.from("platform_payment_gateways").delete().eq("gateway", gateway);
    return null;
  }
  return {
    enabled: data.enabled,
    credentials,
    environment: data.environment as "test" | "live",
  };
}

export async function savePaymentGateway(
  gateway: PaymentGateway,
  enabled: boolean,
  environment: "test" | "live",
  credentials: GatewayCredentials,
  opts?: {
    /**
     * Credential keys that may be missing right now (merged with what is
     * already on file). Used by local dev mode, where Stripe webhook
     * registration is skipped because the app URL is not public.
     */
    skipRequired?: readonly string[];
  }
) {
  const admin = createAdminClient();
  const { data: existing, error: readError } = await admin
    .from("platform_payment_gateways")
    .select("credentials_encrypted")
    .eq("gateway", gateway)
    .maybeSingle();
  if (readError) throw new Error(`Unable to load existing ${gateway} settings: ${readError.message}`);

  const previous = existing?.credentials_encrypted
    ? (JSON.parse(decrypt(existing.credentials_encrypted)) as GatewayCredentials)
    : {};
  const merged = { ...previous };
  for (const [key, value] of Object.entries(credentials)) {
    if (value.trim()) merged[key] = value.trim();
  }
  const skipped = new Set(opts?.skipRequired ?? []);
  const missing = REQUIRED_CREDENTIALS[gateway].filter((key) => !skipped.has(key) && !merged[key]?.trim());
  if (missing.length) {
    throw new Error(`Enter the required ${gateway} credentials: ${missing.join(", ")}.`);
  }

  const { error } = await admin.from("platform_payment_gateways").upsert(
    {
      gateway,
      enabled,
      environment,
      credentials_encrypted: encrypt(JSON.stringify(merged)),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "gateway" }
  );
  if (error) throw new Error(`Unable to save ${gateway} settings: ${error.message}`);
}
