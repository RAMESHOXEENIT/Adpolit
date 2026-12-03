"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, KeyRound, Link2, Loader2, Plug, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PAYMENT_GATEWAYS, type PaymentGateway } from "@/lib/billing/gateways";

const LABELS: Record<PaymentGateway, string> = {
  stripe: "Stripe",
  razorpay: "Razorpay",
  paypal: "PayPal",
  cashfree: "Cashfree",
  payu: "PayU",
};

const FIELDS: Record<PaymentGateway, { key: string; label: string }[]> = {
  stripe: [
    { key: "secretKey", label: "Secret key" },
    { key: "webhookSecret", label: "Webhook signing secret" },
  ],
  razorpay: [
    { key: "keyId", label: "Key ID" },
    { key: "keySecret", label: "Key secret" },
    { key: "webhookSecret", label: "Webhook secret" },
  ],
  paypal: [
    { key: "clientId", label: "Client ID" },
    { key: "clientSecret", label: "Client secret" },
    { key: "webhookId", label: "Webhook ID" },
  ],
  cashfree: [
    { key: "appId", label: "App ID" },
    { key: "secretKey", label: "Secret key" },
    { key: "webhookSecret", label: "Webhook secret" },
  ],
  payu: [
    { key: "merchantKey", label: "Merchant key" },
    { key: "salt", label: "Salt" },
  ],
};

/** Where admins grab the API keys for the one-step connect dialog. */
const KEY_HINTS: Partial<Record<PaymentGateway, string>> = {
  razorpay: "Find the keys in the Razorpay Dashboard → Settings → API Keys & Webhooks.",
  paypal: "Create a REST app at developer.paypal.com → My Apps & Credentials.",
  cashfree: "Find the keys in the Cashfree Dashboard → Developers → API Keys.",
  payu: "Find the values in the PayU Dashboard → Merchant Settings → Merchant Key & Salt.",
};

const GATEWAY_CONNECT_URL = "/api/admin/billing/gateways/connect";

type Status = {
  gateway: PaymentGateway;
  enabled: boolean;
  configured: boolean;
  environment: string;
  oauthAvailable?: boolean;
};

/**
 * Platform admin — payment gateway connect.
 *
 * Stripe connects in one click via OAuth (when STRIPE_CONNECT_CLIENT_ID is
 * configured): the callback stores the access token, registers the webhook,
 * and enables the gateway. Key-based providers (Razorpay, PayPal, Cashfree,
 * PayU) open a dialog where a single "Verify & connect" click live-checks the
 * keys against the provider API and saves them encrypted.
 */
export function PaymentGatewaySettings() {
  const [statuses, setStatuses] = useState<Status[]>([]);
  const [values, setValues] = useState<Record<PaymentGateway, Record<string, string>>>(
    Object.fromEntries(PAYMENT_GATEWAYS.map((gateway) => [gateway, {}])) as Record<
      PaymentGateway,
      Record<string, string>
    >
  );
  const [environments, setEnvironments] = useState<Record<PaymentGateway, "test" | "live">>(
    Object.fromEntries(PAYMENT_GATEWAYS.map((gateway) => [gateway, "test"])) as Record<
      PaymentGateway,
      "test" | "live"
    >
  );
  const [enabled, setEnabled] = useState<Record<PaymentGateway, boolean>>(
    Object.fromEntries(PAYMENT_GATEWAYS.map((gateway) => [gateway, false])) as Record<
      PaymentGateway,
      boolean
    >
  );
  const [busy, setBusy] = useState<PaymentGateway | null>(null);
  const [dialog, setDialog] = useState<PaymentGateway | null>(null);
  const [notice, setNotice] = useState<{ gateway: PaymentGateway; text: string; error: boolean } | null>(null);
  const [banner, setBanner] = useState<{ text: string; error: boolean } | null>(null);

  const loadStatuses = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/billing/gateways");
      const body = (await response.json()) as { gateways?: Status[]; error?: string };
      if (!response.ok || !body.gateways) throw new Error(body.error ?? "Unable to load gateways.");
      setStatuses(body.gateways);
      setEnabled(Object.fromEntries(body.gateways.map((row) => [row.gateway, row.enabled])) as Record<PaymentGateway, boolean>);
      setEnvironments(Object.fromEntries(body.gateways.map((row) => [row.gateway, row.environment])) as Record<PaymentGateway, "test" | "live">);
    } catch (error) {
      setNotice({ gateway: "stripe", text: error instanceof Error ? error.message : "Unable to load gateways.", error: true });
    }
  }, []);

  useEffect(() => {
    void loadStatuses();
  }, [loadStatuses]);

  // Feedback after the OAuth callback redirects back to /admin/billing?…
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get("gateway_connected");
    const error = params.get("gateway_error");
    if (connected && connected in LABELS) {
      const gateway = connected as PaymentGateway;
      setNotice({ gateway, text: `${LABELS[gateway]} connected and enabled for checkout.`, error: false });
    } else if (error) {
      setBanner({ text: error, error: true });
    }
    if (connected || error) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  // Escape closes the connect dialog.
  useEffect(() => {
    if (!dialog) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDialog(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dialog]);

  /** Persist the card-level settings (checkout toggle + environment). */
  async function save(gateway: PaymentGateway) {
    setBusy(gateway);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/billing/gateways", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gateway,
          enabled: enabled[gateway],
          environment: environments[gateway],
          credentials: values[gateway],
        }),
      });
      const body = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || !body.success) throw new Error(body.error ?? `Unable to save ${LABELS[gateway]} settings.`);
      setValues((current) => ({ ...current, [gateway]: {} }));
      setNotice({ gateway, text: `${LABELS[gateway]} settings saved.`, error: false });
    } catch (error) {
      setNotice({ gateway, text: error instanceof Error ? error.message : `Unable to save ${LABELS[gateway]} settings.`, error: true });
    } finally {
      setBusy(null);
    }
  }

  /** One-step connect from the dialog: verify keys live, save, enable. */
  async function connectFromDialog(gateway: PaymentGateway) {
    setBusy(gateway);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/billing/gateways", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gateway,
          enabled: true,
          environment: environments[gateway],
          credentials: values[gateway],
          verify: true,
        }),
      });
      const body = (await response.json()) as {
        success?: boolean;
        verification?: "valid" | "unverified" | null;
        error?: string;
      };
      if (!response.ok || !body.success) throw new Error(body.error ?? `Unable to connect ${LABELS[gateway]}.`);
      setEnabled((current) => ({ ...current, [gateway]: true }));
      setValues((current) => ({ ...current, [gateway]: {} }));
      setDialog(null);
      setNotice({
        gateway,
        text:
          body.verification === "valid"
            ? `${LABELS[gateway]} keys verified and connected — enabled for checkout.`
            : `${LABELS[gateway]} saved. The provider could not be reached to verify the keys — double-check them in its dashboard.`,
        error: false,
      });
      await loadStatuses();
    } catch (error) {
      // Keep the dialog open so the admin can correct the keys.
      setNotice({ gateway, text: error instanceof Error ? error.message : `Unable to connect ${LABELS[gateway]}.`, error: true });
    } finally {
      setBusy(null);
    }
  }

  /** Connect button: OAuth redirect (Stripe) or the one-step dialog. */
  function startConnect(gateway: PaymentGateway, status?: Status) {
    if (status?.oauthAvailable) {
      window.location.href = `${GATEWAY_CONNECT_URL}?gateway=${gateway}`;
      return;
    }
    if (gateway === "stripe") {
      // Manual Stripe keys are handled by the Stripe connection card above;
      // one-click needs STRIPE_CONNECT_CLIENT_ID.
      return;
    }
    setDialog(gateway);
  }

  const dialogStatus = dialog ? statuses.find((row) => row.gateway === dialog) : undefined;
  const dialogNotice = dialog && notice?.gateway === dialog ? notice : null;

  return (
    <div className="space-y-4">
      <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
        Credentials are encrypted at rest and never displayed after saving. Use test credentials until each provider’s verified webhook is configured.
      </p>
      {banner && (
        <p
          role="alert"
          className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm leading-6 text-destructive"
        >
          {banner.text}
        </p>
      )}
      <div className="grid gap-5 xl:grid-cols-2">
        {PAYMENT_GATEWAYS.map((gateway) => {
          const status = statuses.find((row) => row.gateway === gateway);
          const oauthAvailable = Boolean(status?.oauthAvailable);
          // Stripe without OAuth is managed by the Stripe connection card
          // above; every other provider connects through the dialog.
          const connectable = oauthAvailable || gateway !== "stripe";
          const cardNotice = notice?.gateway === gateway ? notice : null;
          return (
            <Card key={gateway} className="rounded-3xl">
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle>{LABELS[gateway]}</CardTitle>
                    <CardDescription className="mt-1">
                      {status?.configured
                        ? oauthAvailable
                          ? "Connected (one-click) — credentials saved"
                          : "Connected — credentials saved"
                        : oauthAvailable
                          ? "Not connected — one-click via Stripe OAuth"
                          : "Not configured — connect with API keys"}
                    </CardDescription>
                  </div>
                  <Button
                    size="sm"
                    disabled={busy !== null || !connectable}
                    title={
                      connectable
                        ? undefined
                        : "Set STRIPE_CONNECT_CLIENT_ID for one-click connect, or use the Stripe connection card above."
                    }
                    onClick={() => startConnect(gateway, status)}
                  >
                    <Link2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
                    {status?.configured ? "Reconnect" : "Connect"}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={enabled[gateway]}
                    onChange={(event) => setEnabled((current) => ({ ...current, [gateway]: event.target.checked }))}
                  />
                  Show as a checkout option
                </label>
                <label className="block space-y-1 text-sm font-medium">
                  Environment
                  <select
                    className="h-10 w-full rounded-md border border-input bg-background px-3"
                    value={environments[gateway]}
                    onChange={(event) =>
                      setEnvironments((current) => ({ ...current, [gateway]: event.target.value as "test" | "live" }))
                    }
                  >
                    <option value="test">Test / sandbox</option>
                    <option value="live">Live</option>
                  </select>
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <Button variant="outline" disabled={busy !== null} onClick={() => void save(gateway)}>
                    {busy === gateway && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                    Save settings
                  </Button>
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                    {status?.configured ? "Keys saved encrypted — never shown again." : "No keys stored yet."}
                  </span>
                </div>
                {cardNotice && (
                  <p
                    role={cardNotice.error ? "alert" : "status"}
                    className={`flex items-center gap-2 text-sm ${cardNotice.error ? "text-destructive" : "text-emerald-700 dark:text-emerald-300"}`}
                  >
                    {!cardNotice.error && <Check className="h-4 w-4 shrink-0" />}
                    {cardNotice.text}
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {dialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setDialog(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="gateway-connect-title"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border bg-background p-6 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="gateway-connect-title" className="text-lg font-semibold tracking-tight">
                  Connect {LABELS[dialog]}
                </h3>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  Paste the API keys once — they are verified live against {LABELS[dialog]} before anything is saved.{" "}
                  {KEY_HINTS[dialog]}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                className="rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground"
                onClick={() => setDialog(null)}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-3 text-xs text-muted-foreground">
              Environment:{" "}
              <span className="font-medium text-foreground">
                {environments[dialog] === "live" ? "Live" : "Test / sandbox"}
              </span>{" "}
              — change it on the card if needed.
            </p>

            <div className="mt-4 space-y-3">
              {FIELDS[dialog].map(({ key, label }) => (
                <label key={key} className="block space-y-1 text-sm font-medium">
                  {label}
                  <Input
                    type="password"
                    autoComplete="new-password"
                    placeholder={dialogStatus?.configured ? "Saved — enter only to replace" : label}
                    value={values[dialog][key] ?? ""}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        [dialog]: { ...current[dialog], [key]: event.target.value },
                      }))
                    }
                  />
                </label>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              <Button disabled={busy !== null} onClick={() => void connectFromDialog(dialog)}>
                {busy === dialog ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Plug className="mr-2 h-4 w-4" aria-hidden="true" />
                )}
                {busy === dialog ? "Verifying…" : "Verify & connect"}
              </Button>
              <Button variant="outline" disabled={busy !== null} onClick={() => setDialog(null)}>
                Cancel
              </Button>
            </div>

            {dialogNotice && (
              <p
                role={dialogNotice.error ? "alert" : "status"}
                className={`mt-3 flex items-start gap-2 text-sm ${dialogNotice.error ? "text-destructive" : "text-emerald-700 dark:text-emerald-300"}`}
              >
                {!dialogNotice.error && <Check className="mt-0.5 h-4 w-4 shrink-0" />}
                {dialogNotice.text}
              </p>
            )}

            <p className="mt-4 text-xs leading-5 text-muted-foreground">
              Credentials are encrypted at rest and never displayed after saving. PayU cannot be verified live —
              double-check its values in the PayU dashboard.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
