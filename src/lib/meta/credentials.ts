import { decrypt } from "@/lib/security/credentials";

export interface MetaCredentials {
  access_token: string;
  expires_at?: number;
}

export function parseMetaCredentials(raw: unknown): MetaCredentials {
  const envelope = typeof raw === "string" ? raw : (raw as { p?: string } | null)?.p;
  if (!envelope) throw new Error("Missing encrypted Meta credentials on connection");

  const value: unknown = JSON.parse(decrypt(envelope));
  if (!value || typeof value !== "object" || !("access_token" in value)) {
    throw new Error("Invalid Meta credentials on connection");
  }

  const credentials = value as { access_token?: unknown; expires_at?: unknown };
  if (typeof credentials.access_token !== "string" || !credentials.access_token) {
    throw new Error("Missing Meta access token on connection");
  }
  if (credentials.expires_at !== undefined && typeof credentials.expires_at !== "number") {
    throw new Error("Invalid Meta token expiry on connection");
  }

  return {
    access_token: credentials.access_token,
    expires_at: credentials.expires_at,
  };
}
