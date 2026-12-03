import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

import { requireSuperadmin } from "@/lib/auth/guards";
import { exchangeGatewayCode } from "@/lib/billing/gateway-connect";
import { connectStripe } from "@/lib/billing/stripe-connect";
import { writeAuditLog } from "@/lib/audit/logger";
import { env } from "@/lib/config/env";

const STATE_COOKIE = "gateway_oauth_state";
const STATE_COOKIE_PATH = "/api/admin/billing/gateways/connect/callback";

function billingRedirect(origin: string, params: Record<string, string>) {
  const url = new URL("/admin/billing", origin);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url.toString();
}

/**
 * Module 35 — One-click payment gateway connect: OAuth callback.
 * Exchanges the authorization code for an access token, then hands it to the
 * shared Stripe connect routine — the webhook endpoint is registered, its
 * signing secret captured, and everything stored encrypted. Tokens never
 * reach the browser.
 */
export async function GET(request: NextRequest) {
  const { user } = await requireSuperadmin();
  const { searchParams, origin } = request.nextUrl;
  const gateway = searchParams.get("gateway") ?? "stripe";
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const oauthError = searchParams.get("error");
  const savedState = request.cookies.get(STATE_COOKIE)?.value;

  const respond = (params: Record<string, string>) => {
    const response = NextResponse.redirect(billingRedirect(origin, params));
    response.cookies.set(STATE_COOKIE, "", {
      httpOnly: true,
      secure: env.isProd,
      sameSite: "lax",
      path: STATE_COOKIE_PATH,
      maxAge: 0,
    });
    return response;
  };

  if (gateway !== "stripe") {
    return respond({ gateway_error: "One-click connect supports Stripe only." });
  }
  if (oauthError) {
    return respond({
      gateway_error:
        oauthError === "access_denied"
          ? "Stripe authorization was cancelled — nothing was saved."
          : `Stripe returned an error: ${oauthError}`,
    });
  }
  if (!code || !state || !savedState || savedState !== state) {
    return respond({ gateway_error: "The Stripe connect callback could not be verified. Try connecting again." });
  }

  try {
    const { accessToken, livemode } = await exchangeGatewayCode("stripe", code);
    const result = await connectStripe(accessToken, { livemode });

    await writeAuditLog({
      organizationId: null,
      actorUserId: user.id,
      action: "billing.gateway_connected",
      entityType: "payment_gateway",
      entityId: "stripe",
      metadata: { via: "oauth", environment: result.status.environment, webhookCreated: result.webhookCreated },
    });

    revalidatePath("/admin/billing");
    return respond({ gateway_connected: "stripe" });
  } catch (error) {
    console.error("[gateway-oauth] Stripe connect callback failed", error);
    return respond({
      gateway_error: error instanceof Error ? error.message : "Stripe connect failed. Try connecting again.",
    });
  }
}