import { createBrowserClient } from "@supabase/ssr";

/**
 * Module 02 — Supabase Configuration
 * Browser-side client. Uses the anon key only; all access is filtered by RLS.
 *
 * NOTE: the client is intentionally untyped at the supabase-js layer for now —
 * `src/types/database.ts` mirrors the schema and should replace this once
 * regenerated from the live DB (`npx supabase gen types ...`).
 */
export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  if (!url || !anonKey) {
    // Give an actionable error instead of supabase-js's generic one.
    throw new Error(
      "Supabase is not configured: NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY are empty. " +
        "Set them in .env.local (see .env.example), then RESTART the dev server — " +
        "NEXT_PUBLIC_ variables are inlined into the client bundle at compile time, " +
        "so editing .env.local is not enough while `next dev` is running."
    );
  }
  return createBrowserClient(url, anonKey);
}
