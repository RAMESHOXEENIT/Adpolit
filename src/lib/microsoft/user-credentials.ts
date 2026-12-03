import { decrypt, encrypt } from "@/lib/security/credentials";
import { createAdminClient } from "@/lib/supabase/admin";

export interface MicrosoftUserCredentials {
  clientId: string;
  clientSecret: string;
  developerToken: string;
}

function parseCredentials(encrypted: string): MicrosoftUserCredentials {
  const value = JSON.parse(decrypt(encrypted)) as Partial<MicrosoftUserCredentials>;
  if (!value.clientId || !value.clientSecret || !value.developerToken) {
    throw new Error("Saved Microsoft Ads credentials are incomplete. Save them again.");
  }
  return {
    clientId: value.clientId,
    clientSecret: value.clientSecret,
    developerToken: value.developerToken,
  };
}

export async function getMicrosoftUserCredentials(userId: string) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("user_microsoft_ads_credentials")
    .select("credentials_encrypted")
    .eq("user_id", userId)
    .maybeSingle();
  if (error?.code === "PGRST205") return null;
  if (error) throw new Error(`Unable to load your Microsoft Ads settings: ${error.message}`);
  return data ? parseCredentials(data.credentials_encrypted) : null;
}

export async function saveMicrosoftUserCredentials(
  userId: string,
  credentials: MicrosoftUserCredentials
) {
  const admin = createAdminClient();
  const { data: existing, error: readError } = await admin
    .from("user_microsoft_ads_credentials")
    .select("credentials_encrypted")
    .eq("user_id", userId)
    .maybeSingle();
  if (readError && readError.code !== "PGRST205") {
    throw new Error(`Unable to load your existing Microsoft Ads settings: ${readError.message}`);
  }

  const previous = existing
    ? parseCredentials(existing.credentials_encrypted)
    : { clientId: "", clientSecret: "", developerToken: "" };
  const merged = {
    clientId: credentials.clientId.trim() || previous.clientId,
    clientSecret: credentials.clientSecret.trim() || previous.clientSecret,
    developerToken: credentials.developerToken.trim() || previous.developerToken,
  };
  const missing = Object.entries(merged)
    .filter(([, value]) => !value)
    .map(([name]) => name);
  if (missing.length) {
    throw new Error(`Please provide the missing Microsoft Ads credentials: ${missing.join(", ")}.`);
  }

  const { error } = await admin.from("user_microsoft_ads_credentials").upsert(
    {
      user_id: userId,
      credentials_encrypted: encrypt(JSON.stringify(merged)),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );
  if (error?.code === "PGRST205") {
    throw new Error("Apply Supabase migration 0014_user_microsoft_credentials.sql before saving Microsoft Ads credentials.");
  }
  if (error) throw new Error(`Unable to save Microsoft Ads credentials: ${error.message}`);
}
