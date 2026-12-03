import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { writeAuditLog } from "@/lib/audit/logger";

/**
 * Module 03 — Email verification / OAuth callback.
 * Confirms the auth code and redirects into the app.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/onboarding";

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      await writeAuditLog({
        organizationId: null,
        actorUserId: data.user.id,
        action: "auth.login",
        entityType: "user",
        entityId: data.user.id,
        metadata: { method: "oauth_callback" },
      });
    }
  }

  return NextResponse.redirect(`${origin}${next}`);
}
