import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import { env } from "@/lib/config/env";

/**
 * Module 02 / 09 / 37 — Admin client (service role).
 * Bypasses RLS. ONLY for trusted server code: sync jobs, webhooks, audit
 * writes and cross-organization system operations. Never expose to browser.
 */
export function createAdminClient() {
  if (!env.supabase.url || !env.supabase.serviceRoleKey) {
    throw new Error(
      "Supabase admin is not configured: NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are empty. " +
        "Set them in .env.local and restart the dev server."
    );
  }
  return createSupabaseClient(env.supabase.url, env.supabase.serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

