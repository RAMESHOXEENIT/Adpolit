import Stripe from "stripe";

import { getSavedPaymentGateway, savePaymentGateway } from "@/lib/billing/gateways";
import { env } from "@/lib/config/env";

/**
 * One-click Stripe onboarding for Platform admin (Module 35).
 *
 * Takes the account's secret key, registers (or reuses) the billing webhook
 * endpoint for this deployment, captures the signing secret that Stripe only
 * returns at creation time, and stores both values encrypted in
 * `platform_payment_gateways` — no `.env.local` edits required.
 */

/** Events consumed by /api/webhooks/stripe. */
export const STRIPE_WEBHOOK_EVENTS = [
  "checkout.session.completed",
  "invoice.payment_failed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "customer.subscription.deleted",
] as const;

// Pin webhook payloads to the installed `stripe` package version
// (types/LatestApiVersion) so the webhook handler's field reads stay valid.
const WEBHOOK_API_VERSION = "2025-02-24.acacia";

export function stripeWebhookUrl(): string {
  return `${env.app.url.replace(/\/+$/, "")}/api/webhooks/stripe`;
}

/**
 * Stripe refuses webhook endpoints on loopback/private hosts, failing only at
 * endpoint-creation time with a cryptic "Invalid URL: URL must be publicly
 * accessible" error. Detect the problem up front so the admin gets an
 * actionable message instead.
 */
export function publicWebhookUrlProblem(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return `NEXT_PUBLIC_APP_URL is not a valid URL (got "${env.app.url}"). Set it to your public https:// URL.`;
  }
  const host = parsed.hostname.toLowerCase();
  const isPrivateHost =
    host === "localhost" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host.endsWith(".local") ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^169\.254\./.test(host);
  if (!isPrivateHost) return null;
  return (
    `Stripe cannot register webhooks on ${url} — the callback URL must be publicly accessible. ` +
    "For local development, expose this app with a tunnel (e.g. `ngrok http 3000` or the Stripe CLI), " +
    "set NEXT_PUBLIC_APP_URL to the public https:// URL it prints, restart the dev server, and re-run setup."
  );
}

export interface StripeConnectStatus {
  configured: boolean;
  enabled: boolean;
  environment: "test" | "live" | null;
  keyHint: string | null;
  webhookUrl: string;
  webhookSecretSaved: boolean;
  endpointRegistered: boolean;
  endpointId: string | null;
  eventsComplete: boolean;
  missingEvents: string[];
  /**
   * True when NEXT_PUBLIC_APP_URL is not publicly reachable — the key is
   * saved but the webhook endpoint cannot be registered, so Stripe events
   * will not reach this deployment.
   */
  localDevMode: boolean;
  error: string | null;
}

function maskKey(key: string): string {
  return `${key.slice(0, 8)}…${key.slice(-4)}`;
}

function friendlyStripeError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  if (/invalid url|publicly accessible/i.test(message)) {
    return (
      publicWebhookUrlProblem(stripeWebhookUrl()) ??
      "Stripe rejected the webhook URL — it must be a publicly accessible HTTPS URL."
    );
  }
  if (/invalid api key|authentication/i.test(message)) {
    return "Stripe rejected the secret key. Make sure it is active and matches the mode (test vs live).";
  }
  if (/permission|not have access/i.test(message)) {
    return "This Stripe key cannot manage webhook endpoints. Use the account's standard secret key.";
  }
  return message;
}

/** Live status of the saved Stripe connection and its webhook endpoint. */
export async function getStripeConnectStatus(): Promise<StripeConnectStatus> {
  const webhookUrl = stripeWebhookUrl();
  const urlProblem = publicWebhookUrlProblem(webhookUrl);
  const status: StripeConnectStatus = {
    configured: false,
    enabled: false,
    environment: null,
    keyHint: null,
    webhookUrl,
    webhookSecretSaved: false,
    endpointRegistered: false,
    endpointId: null,
    eventsComplete: false,
    missingEvents: [],
    localDevMode: Boolean(urlProblem),
    error: null,
  };

  let saved: Awaited<ReturnType<typeof getSavedPaymentGateway>>;
  try {
    saved = await getSavedPaymentGateway("stripe");
  } catch (err) {
    status.error = err instanceof Error ? err.message : "Unable to read saved Stripe settings.";
    return status;
  }
  const secretKey = saved?.credentials.secretKey?.trim() ?? "";
  if (!saved || !secretKey || /placeholder/i.test(secretKey)) return status;

  status.configured = true;
  status.enabled = saved.enabled;
  status.environment = saved.environment;
  status.keyHint = maskKey(secretKey);
  status.webhookSecretSaved = Boolean(saved.credentials.webhookSecret?.trim());

  try {
    const endpoints = await new Stripe(secretKey).webhookEndpoints.list({ limit: 100 });
    const endpoint = endpoints.data.find((row) => row.url === webhookUrl);
    if (endpoint) {
      status.endpointRegistered = true;
      status.endpointId = endpoint.id;
      status.missingEvents = STRIPE_WEBHOOK_EVENTS.filter(
        (event) => !endpoint.enabled_events.includes("*") && !endpoint.enabled_events.includes(event)
      );
      status.eventsComplete = status.missingEvents.length === 0;
      const savedEndpointId = saved.credentials.webhookEndpointId?.trim();
      if (savedEndpointId && savedEndpointId !== endpoint.id) {
        status.error =
          "A different webhook endpoint is registered for this URL. Re-run setup to capture its signing secret.";
      } else if (!savedEndpointId && !status.webhookSecretSaved) {
        status.error =
          "The endpoint exists but its signing secret was never captured. Re-run setup to recreate it.";
      }
    } else if (status.webhookSecretSaved) {
      status.error =
        "The saved signing secret belongs to an endpoint that no longer exists. Re-run setup to recreate it.";
    }
  } catch (err) {
    status.error = friendlyStripeError(err);
  }

  // Non-public app URL: the endpoint cannot be registered at all, so show the
  // local-dev explanation ahead of any stale-endpoint hints.
  if (status.localDevMode) {
    status.error = urlProblem
      ? `Local dev mode — ${urlProblem} The key is saved and checkout can be tested, but Stripe events will not reach this app until NEXT_PUBLIC_APP_URL is public and setup is re-run.`
      : null;
  }

  return status;
}

/** Returns the saved Stripe secret key, or throws when nothing is connected yet. */
export async function getSavedStripeSecretKey(): Promise<string> {
  let saved: Awaited<ReturnType<typeof getSavedPaymentGateway>>;
  try {
    saved = await getSavedPaymentGateway("stripe");
  } catch (err) {
    throw new Error(err instanceof Error ? err.message : "Unable to read saved Stripe settings.");
  }
  const secretKey = saved?.credentials.secretKey?.trim() ?? "";
  if (!secretKey || /placeholder/i.test(secretKey)) {
    throw new Error("No Stripe key is saved yet. Enter your Stripe secret key to connect.");
  }
  return secretKey;
}


/**
 * One click: validate the secret key (or OAuth access token), register the
 * webhook endpoint for this deployment (reusing it when the signing secret is
 * already known), save both values encrypted, and enable the gateway for
 * checkout.
 *
 * `secretKeyInput` accepts either a regular secret key (sk_…/rk_… with
 * test/live) or a Stripe Connect OAuth access token — OAuth tokens carry no
 * test/live marker, so `opts.livemode` (from the token exchange) or the
 * account's balance endpoint determines the environment.
 */
export async function connectStripe(
  secretKeyInput: string,
  opts?: { livemode?: boolean }
): Promise<{ status: StripeConnectStatus; webhookCreated: boolean }> {
  const secretKey = secretKeyInput.trim();
  if (!secretKey || /placeholder/i.test(secretKey)) {
    throw new Error("Enter your Stripe secret key (sk_test_… or sk_live_…).");
  }
  const looksLikeSecretKey = /^(sk|rk)_(test|live)_/.test(secretKey);
  if (!looksLikeSecretKey && !/^sk_/.test(secretKey)) {
    throw new Error(
      "That does not look like a Stripe secret key or Connect access token. It should start with sk_test_, sk_live_, rk_test_, or rk_live_."
    );
  }
  // Stripe rejects loopback/private webhook URLs at endpoint-creation time.
  // Instead of failing the whole connect, switch to local dev mode: the key is
  // validated and saved, webhook registration is skipped, and the status card
  // explains that Stripe events cannot reach this app yet.
  const urlProblem = publicWebhookUrlProblem(stripeWebhookUrl());
  const localDevMode = Boolean(urlProblem);
  let environment: "test" | "live" = looksLikeSecretKey
    ? secretKey.includes("_live_")
      ? "live"
      : "test"
    : "test";
  const stripe = new Stripe(secretKey);
  const webhookUrl = stripeWebhookUrl();

  // Listing endpoints also validates the key before anything is saved.
  let endpoints: Stripe.ApiList<Stripe.WebhookEndpoint>;
  try {
    endpoints = await stripe.webhookEndpoints.list({ limit: 100 });
  } catch (err) {
    throw new Error(friendlyStripeError(err));
  }

  // OAuth access tokens carry no test/live marker — resolve the environment
  // from the token exchange response, falling back to the account balance.
  if (!looksLikeSecretKey) {
    if (typeof opts?.livemode === "boolean") {
      environment = opts.livemode ? "live" : "test";
    } else {
      environment = (await stripe.balance.retrieve()).livemode ? "live" : "test";
    }
  }

  if (localDevMode) {
    // No webhook can be registered on a non-public URL — save just the key
    // (a previously captured signing secret is preserved by the merge).
    await savePaymentGateway("stripe", true, environment, { secretKey }, {
      skipRequired: ["webhookSecret"],
    });
    return { status: await getStripeConnectStatus(), webhookCreated: false };
  }

  let saved: Awaited<ReturnType<typeof getSavedPaymentGateway>>;
  try {
    saved = await getSavedPaymentGateway("stripe");
  } catch {
    saved = null;
  }
  const savedSecret = saved?.credentials.webhookSecret?.trim() ?? "";
  const savedEndpointId = saved?.credentials.webhookEndpointId?.trim() ?? "";

  let endpoint: Stripe.WebhookEndpoint | null =
    endpoints.data.find((row) => row.url === webhookUrl) ?? null;
  let webhookSecret = "";
  let webhookCreated = false;

  if (endpoint && savedSecret && savedEndpointId === endpoint.id) {
    // Reuse the endpoint we already own — its signing secret is on file.
    webhookSecret = savedSecret;
    const missing = STRIPE_WEBHOOK_EVENTS.filter(
      (event) => !endpoint!.enabled_events.includes("*") && !endpoint!.enabled_events.includes(event)
    );
    if (missing.length) {
      // Existing endpoint events are typed as plain strings by Stripe; narrow
      // the merged list back to the parameter's event union.
      const merged = [
        ...new Set([...endpoint.enabled_events, ...STRIPE_WEBHOOK_EVENTS]),
      ] as Stripe.WebhookEndpointUpdateParams.EnabledEvent[];
      endpoint = await stripe.webhookEndpoints.update(endpoint.id, {
        enabled_events: merged,
      });
    }
  } else {
    if (endpoint) {
      // An endpoint exists for our URL but its signing secret was never
      // captured (Stripe only reveals it at creation) — recreate it.
      await stripe.webhookEndpoints.del(endpoint.id);
    }
    endpoint = await stripe.webhookEndpoints.create({
      url: webhookUrl,
      enabled_events: [...STRIPE_WEBHOOK_EVENTS],
      description: "AdPilot AI subscription billing",
      api_version: WEBHOOK_API_VERSION,
      metadata: { managed_by: "adpilot" },
    });
    webhookSecret = endpoint.secret ?? "";
    webhookCreated = true;
    if (!webhookSecret) {
      throw new Error(
        "Stripe created the webhook endpoint but did not return its signing secret. Run setup again."
      );
    }
  }

  await savePaymentGateway("stripe", true, environment, {
    secretKey,
    webhookSecret,
    webhookEndpointId: endpoint.id,
  });

  return { status: await getStripeConnectStatus(), webhookCreated };
}
