import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";

import { requireSuperadmin } from "@/lib/auth/guards";
import { buildGatewayAuthorizeUrl, isOauthConnectible, type OAuthGateway } from "@/lib/billing/gateway-connect";
import { isPaymentGateway } from "@/lib/billing/gateways";
import { env } from "@/lib/config/env";

const STATE_COOKIE = "gateway_oauth_state";
const STATE_COOKIE_PATH = "/api/admin/billing/gateways/connect/callback";

/**
 * Module 35 — One-click payment gateway connect: start the OAuth flow.
 * Platform admin → Plans & pricing → Connect (Stripe) redirects the browser
 * here, which bounces the admin through the provider's consent screen and
 * back to the callback route. The state token binds the callback to this
 * browser session (CSRF protection), mirroring the Google OAuth pattern.
 */
export async function GET(request: Request) {
  await requireSuperadmin();
  const url = new URL(request.url);
  const gateway = url.searchParams.get("gateway");
  const billingUrl = new URL("/admin/billing", url.origin);

  const failWith = (message: string) => {
    billingUrl.searchParams.set("gateway_error", message);
    return NextResponse.redirect(billingUrl);
  };

  if (!isPaymentGateway(gateway)) return failWith("Unknown payment gateway.");
  if (!(await isOauthConnectible(gateway))) {
    return failWith(
      `One-click connect is not configured for ${gateway}. Set STRIPE_CONNECT_CLIENT_ID or paste API keys in the gateway dialog.`
    );
  }

  const state = randomBytes(32).toString("base64url");
  const response = NextResponse.redirect(
    await buildGatewayAuthorizeUrl(gateway as OAuthGateway, state)
  );
  response.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: "lax",
    path: STATE_COOKIE_PATH,
    maxAge: 600,
  });
  return response;
}