import type { PaymentGateway } from "@/lib/billing/gateways";
import { getSavedPaymentGateway } from "@/lib/billing/gateways";
import { env } from "@/lib/config/env";

/**
 * Module 35 — One-click payment gateway connect (OAuth-style).
 *
 * Stripe is the only provider in PAYMENT_GATEWAYS that offers account-linking
 * OAuth whose resulting access token can call the payments API directly.
 * Razorpay, PayPal, Cashfree, and PayU have no OAuth flow — admins connect
 * those by pasting API keys once in the per-gateway dialog (verified live
 * server-side by `@/lib/billing/gateway-verify` before saving).
 */

export type OAuthGateway = Extract<PaymentGateway, "stripe">;

/** Reads Stripe Connect application credentials from the saved gateway (DB)
 * first, falling back to env vars. These are the platform's own Connect app
 * credentials, not the connected account's API keys. */
async function getStripeConnectCredentials(): Promise<{
  clientId: string;
  clientSecret: string;
}> {
  let saved;
  try {
    saved = await getSavedPaymentGateway("stripe");
  } catch {
    saved = null;
  }
  const credentials = saved?.credentials ?? {};
  return {
    clientId: credentials.connectClientId ?? env.stripe.connectClientId,
    clientSecret: credentials.connectClientSecret ?? env.stripe.connectClientSecret,
  };
}

export async function isOauthConnectible(gateway: PaymentGateway): Promise<boolean> {
  if (gateway !== "stripe") return false;
  const { clientId } = await getStripeConnectCredentials();
  return Boolean(clientId);
}

function appBaseUrl(): string {
  return env.app.url.replace(/\/+$/, "");
}

export function gatewayCallbackUrl(): string {
  return `${appBaseUrl()}/api/admin/billing/gateways/connect/callback`;
}

/** Build the provider authorization URL for a one-click connect redirect. */
export async function buildGatewayAuthorizeUrl(
  gateway: OAuthGateway,
  state: string
): Promise<string> {
  if (gateway !== "stripe") {
    throw new Error(`One-click OAuth connect is not available for ${gateway}.`);
  }
  const { clientId } = await getStripeConnectCredentials();
  const params = new URLSearchParams({
    response_type: "code",
    scope: "read_write",
    client_id: clientId,
    redirect_uri: gatewayCallbackUrl(),
    state,
  });
  return `https://connect.stripe.com/oauth/authorize?${params.toString()}`;
}

/**
 * Exchange the provider authorization code for an access token.
 * The Stripe token response also reports `livemode`, which we reuse to pick
 * the gateway environment without an extra API round-trip.
 */
export async function exchangeGatewayCode(
  gateway: OAuthGateway,
  code: string
): Promise<{ accessToken: string; livemode?: boolean }> {
  if (gateway !== "stripe") {
    throw new Error(`One-click OAuth connect is not available for ${gateway}.`);
  }
  const { clientId, clientSecret } = await getStripeConnectCredentials();
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    client_id: clientId,
  });
  if (clientSecret) {
    body.set("client_secret", clientSecret);
  }

  const response = await fetch("https://connect.stripe.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = (await response.json().catch(() => ({}))) as {
    access_token?: string;
    livemode?: boolean;
    error?: string;
    error_description?: string;
  };
  if (!response.ok || !data.access_token) {
    throw new Error(
      data.error_description ?? data.error ?? "Stripe rejected the OAuth authorization code. Try connecting again."
    );
  }
  return { accessToken: data.access_token, livemode: Boolean(data.livemode) };
}