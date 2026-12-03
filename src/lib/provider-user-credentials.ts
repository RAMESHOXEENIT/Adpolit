import { decrypt, encrypt } from "@/lib/security/credentials";
import { createAdminClient } from "@/lib/supabase/admin";

export type UserAdProvider = "google" | "meta";

export interface UserGoogleAdsCredentials {
  clientId: string;
  clientSecret: string;
  developerToken: string;
  loginCustomerId?: string;
}

export interface UserMetaAdsCredentials {
  appId: string;
  appSecret: string;
}

export type UserAdProviderCredentials = UserGoogleAdsCredentials | UserMetaAdsCredentials;

const TABLES: Record<UserAdProvider, string> = {
  google: "user_google_ads_credentials",
  meta: "user_meta_ads_credentials",
};

const REQUIRED_FIELDS: Record<UserAdProvider, readonly string[]> = {
  google: ["clientId", "clientSecret", "developerToken"],
  meta: ["appId", "appSecret"],
};

export async function getUserAdProviderCredentials(
  userId: string,
  provider: UserAdProvider
): Promise<UserAdProviderCredentials | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from(TABLES[provider])
    .select("credentials_encrypted")
    .eq("user_id", userId)
    .maybeSingle();
  if (error?.code === "PGRST205") return null;
  if (error) throw new Error(`Unable to load your ${provider} Ads settings: ${error.message}`);
  if (!data) return null;

  let credentials: unknown;
  try {
    credentials = JSON.parse(decrypt(data.credentials_encrypted));
  } catch (error) {
    console.error(`Unable to decrypt user ${provider} Ads credentials`, error);
    throw new Error(`Your saved ${provider} Ads credentials could not be read. Please save them again.`);
  }
  if (!credentials || typeof credentials !== "object") {
    throw new Error(`Your saved ${provider} Ads credentials are invalid. Please save them again.`);
  }
  const record = credentials as Record<string, unknown>;
  if (REQUIRED_FIELDS[provider].some((key) => typeof record[key] !== "string" || !record[key])) {
    throw new Error(`Your saved ${provider} Ads credentials are incomplete. Please save them again.`);
  }
  return credentials as UserAdProviderCredentials;
}

export async function saveUserAdProviderCredentials(
  userId: string,
  provider: UserAdProvider,
  credentials: Record<string, string>
): Promise<void> {
  const admin = createAdminClient();
  const { data: existing, error: readError } = await admin
    .from(TABLES[provider])
    .select("credentials_encrypted")
    .eq("user_id", userId)
    .maybeSingle();
  if (readError && readError.code !== "PGRST205") {
    throw new Error(`Unable to load your existing ${provider} Ads settings: ${readError.message}`);
  }

  let previous: Record<string, unknown> = {};
  if (existing) {
    try {
      previous = JSON.parse(decrypt(existing.credentials_encrypted)) as Record<string, unknown>;
    } catch (error) {
      console.error(`Unable to decrypt existing user ${provider} Ads credentials`, error);
      throw new Error(`Existing ${provider} Ads settings could not be read. Please contact support.`);
    }
  }

  const merged: Record<string, string> = {};
  for (const field of REQUIRED_FIELDS[provider]) {
    const value = credentials[field]?.trim();
    const savedValue = previous[field];
    merged[field] = value || (typeof savedValue === "string" ? savedValue : "");
  }
  if (provider === "google") {
    const loginCustomerId = credentials.loginCustomerId?.trim();
    if (loginCustomerId) merged.loginCustomerId = loginCustomerId.replace(/\D/g, "");
    else if (typeof previous.loginCustomerId === "string") {
      merged.loginCustomerId = previous.loginCustomerId;
    }
  }

  const missing = REQUIRED_FIELDS[provider].filter((field) => !merged[field]);
  if (missing.length) {
    throw new Error(`Enter the missing ${provider} Ads values: ${missing.join(", ")}.`);
  }
  if (provider === "google" && merged.loginCustomerId && !/^\d{1,20}$/.test(merged.loginCustomerId)) {
    throw new Error("The Google Ads manager customer ID must contain digits only.");
  }

  const { error } = await admin.from(TABLES[provider]).upsert(
    {
      user_id: userId,
      credentials_encrypted: encrypt(JSON.stringify(merged)),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );
  if (error?.code === "PGRST205") {
    throw new Error("Apply Supabase migration 0015_user_google_meta_credentials.sql before saving these settings.");
  }
  if (error) throw new Error(`Unable to save your ${provider} Ads settings: ${error.message}`);
}
