import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";

import { requirePermission } from "@/lib/auth/guards";
import { buildMetaAuthorizationUrl } from "@/lib/meta/oauth";
import { env } from "@/lib/config/env";
import { getUserAdProviderCredentials } from "@/lib/provider-user-credentials";

/** Module 27 — Meta OAuth: start the flow. */
export async function GET(request: Request) {
  const { user } = await requirePermission("connections:connect");
  const credentials = await getUserAdProviderCredentials(user.id, "meta");
  if (!credentials || !("appId" in credentials)) {
    return NextResponse.redirect(new URL("/connections?error=meta_not_configured", request.url));
  }
  const state = randomBytes(32).toString("base64url");
  const response = NextResponse.redirect(buildMetaAuthorizationUrl(state, credentials));

  response.cookies.set("meta_oauth_state", `${user.id}.${state}`, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: "lax",
    path: "/api/auth/meta/callback",
    maxAge: 600,
  });
  return response;
}
