import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";

import { requirePermission } from "@/lib/auth/guards";
import { env } from "@/lib/config/env";
import { buildMicrosoftAuthorizationUrl } from "@/lib/microsoft/oauth";
import { getMicrosoftUserCredentials } from "@/lib/microsoft/user-credentials";

const STATE_COOKIE = "microsoft_oauth_state";
const STATE_COOKIE_PATH = "/api/auth/microsoft/callback";

export async function GET(request: Request) {
  const { user, organizationId } = await requirePermission("connections:connect");
  const credentials = await getMicrosoftUserCredentials(user.id);
  if (!credentials) {
    return NextResponse.redirect(new URL("/connections?error=microsoft_not_configured", request.url));
  }

  const state = randomBytes(32).toString("base64url");
  const response = NextResponse.redirect(buildMicrosoftAuthorizationUrl(state, credentials));
  response.cookies.set(STATE_COOKIE, `${user.id}.${organizationId}.${state}`, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: "lax",
    path: STATE_COOKIE_PATH,
    maxAge: 600,
  });
  return response;
}
