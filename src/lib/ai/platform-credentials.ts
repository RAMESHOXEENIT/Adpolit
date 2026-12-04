import { revalidateTag, unstable_cache } from "next/cache";

import { env } from "@/lib/config/env";
import { decrypt, encrypt } from "@/lib/security/credentials";
import { createAdminClient } from "@/lib/supabase/admin";

export interface OpenAiApiKeyStatus {
  configured: boolean;
  source: "admin" | "environment" | "missing";
  updatedAt: string | null;
  storageAvailable: boolean;
}

async function readStoredCredential() {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("platform_ai_credentials")
    .select("api_key_encrypted, updated_at")
    .eq("provider", "openai")
    .maybeSingle();

  if (error?.code === "PGRST205") {
    return { credential: null, storageAvailable: false };
  }
  if (error) {
    throw new Error(`Unable to load OpenAI platform settings: ${error.message}`);
  }

  return {
    credential: data
      ? {
          apiKeyEncrypted: data.api_key_encrypted as string,
          updatedAt: data.updated_at as string,
        }
      : null,
    storageAvailable: true,
  };
}

const getStoredCredential = unstable_cache(
  readStoredCredential,
  ["platform-openai-credential"],
  { revalidate: 300, tags: ["platform-ai-credentials"] }
);

export async function getOpenAiApiKey(): Promise<string> {
  const { credential } = await getStoredCredential();
  return credential ? decrypt(credential.apiKeyEncrypted) : env.ai.apiKey;
}

export async function getOpenAiApiKeyStatus(): Promise<OpenAiApiKeyStatus> {
  const { credential, storageAvailable } = await readStoredCredential();
  if (credential) {
    decrypt(credential.apiKeyEncrypted);
    return {
      configured: true,
      source: "admin",
      updatedAt: credential.updatedAt,
      storageAvailable,
    };
  }

  const environmentKeyIsOpenAi = env.ai.provider !== "anthropic" && Boolean(env.ai.apiKey);
  return {
    configured: environmentKeyIsOpenAi,
    source: environmentKeyIsOpenAi ? "environment" : "missing",
    updatedAt: null,
    storageAvailable,
  };
}

export async function saveOpenAiApiKey(apiKey: string): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin.from("platform_ai_credentials").upsert(
    {
      provider: "openai",
      api_key_encrypted: encrypt(apiKey),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "provider" }
  );

  if (error?.code === "PGRST205") {
    throw new Error("Apply Supabase migration 0022_platform_ai_credentials.sql before saving an OpenAI key.");
  }
  if (error) throw new Error(`Unable to save OpenAI platform settings: ${error.message}`);
  revalidateTag("platform-ai-credentials");
}

export async function removeOpenAiApiKey(): Promise<boolean> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("platform_ai_credentials")
    .delete()
    .eq("provider", "openai")
    .select("provider");

  if (error?.code === "PGRST205") {
    throw new Error("Apply Supabase migration 0022_platform_ai_credentials.sql before managing an OpenAI key.");
  }
  if (error) throw new Error(`Unable to remove the OpenAI platform key: ${error.message}`);
  revalidateTag("platform-ai-credentials");
  return Boolean(data?.length);
}
