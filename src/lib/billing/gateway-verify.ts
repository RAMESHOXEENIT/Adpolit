import type { GatewayCredentials, PaymentGateway } from "@/lib/billing/gateways";

/**
 * Module 35 — Live verification of payment gateway credentials.
 *
 * When an admin connects a key-based gateway (Razorpay, PayPal, Cashfree,
 * PayU) from the per-gateway dialog, the keys are checked against the
 * provider's API before anything is saved. Providers without a safe
 * validation endpoint (PayU signs every request with a per-transaction hash)
 * are reported as "unverified" instead of being blocked.
 */

export type VerificationResult =
  | { status: "valid" }
  | { status: "unverified" }
  | { status: "invalid"; message: string };

const VERIFY_TIMEOUT_MS = 8_000;

async function probe(url: string, init: RequestInit): Promise<number | null> {
  try {
    const response = await fetch(url, { ...init, signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS) });
    return response.status;
  } catch {
    // Network failure / timeout — cannot confirm either way.
    return null;
  }
}

function basicAuth(username: string, password: string): string {
  return `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`;
}

async function verifyRazorpay(credentials: GatewayCredentials): Promise<VerificationResult> {
  const status = await probe("https://api.razorpay.com/v1/payments?count=1", {
    headers: { Authorization: basicAuth(credentials.keyId ?? "", credentials.keySecret ?? "") },
  });
  if (status === 200) return { status: "valid" };
  if (status === 401 || status === 403) {
    return { status: "invalid", message: "Razorpay rejected the Key ID / key secret. Check the API keys." };
  }
  return { status: "unverified" };
}

async function verifyPaypal(credentials: GatewayCredentials): Promise<VerificationResult> {
  const body = new URLSearchParams({ grant_type: "client_credentials" });
  const status = await probe("https://api-m.paypal.com/v1/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: basicAuth(credentials.clientId ?? "", credentials.clientSecret ?? ""),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
  if (status === 200) return { status: "valid" };
  if (status === 401 || status === 403) {
    return { status: "invalid", message: "PayPal rejected the client ID / secret. Check the REST app credentials." };
  }
  return { status: "unverified" };
}

async function verifyCashfree(
  credentials: GatewayCredentials,
  environment: "test" | "live"
): Promise<VerificationResult> {
  const host = environment === "live" ? "api.cashfree.com" : "sandbox.cashfree.com";
  const status = await probe(`https://${host}/pg/orders`, {
    headers: {
      "x-client-id": credentials.appId ?? "",
      "x-client-secret": credentials.secretKey ?? "",
    },
  });
  if (status === 200) return { status: "valid" };
  if (status === 401 || status === 403) {
    return { status: "invalid", message: "Cashfree rejected the App ID / secret key. Check the API keys." };
  }
  return { status: "unverified" };
}

/** Best-effort live check; never throws. */
export async function verifyGatewayCredentials(
  gateway: PaymentGateway,
  credentials: GatewayCredentials,
  environment: "test" | "live"
): Promise<VerificationResult> {
  try {
    switch (gateway) {
      case "razorpay":
        return await verifyRazorpay(credentials);
      case "paypal":
        return await verifyPaypal(credentials);
      case "cashfree":
        return await verifyCashfree(credentials, environment);
      case "payu":
      case "stripe":
        return { status: "unverified" };
    }
  } catch {
    return { status: "unverified" };
  }
}