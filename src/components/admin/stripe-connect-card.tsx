"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Loader2, RefreshCw, Webhook } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type ConnectStatus = {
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
  localDevMode?: boolean;
  error: string | null;
};

/**
 * Platform admin — one-click Stripe connect.
 * Paste the secret key once; the server registers the webhook endpoint,
 * captures its signing secret, and stores everything encrypted.
 */
export function StripeConnectCard() {
  const [status, setStatus] = useState<ConnectStatus | null>(null);
  const [secretKey, setSecretKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/billing/stripe-connect");
      const body = (await response.json()) as { status?: ConnectStatus; error?: string };
      if (!response.ok || !body.status) throw new Error(body.error ?? "Unable to load status.");
      setStatus(body.status);
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Unable to load status.", error: true });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  async function connect(withNewKey: boolean) {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/billing/stripe-connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(withNewKey ? { secretKey } : {}),
      });
      const body = (await response.json()) as { status?: ConnectStatus; error?: string };
      if (!response.ok || !body.status) throw new Error(body.error ?? "Unable to connect Stripe.");
      setStatus(body.status);
      setSecretKey("");
      setMessage({
        text: body.status.localDevMode
          ? `Stripe key saved (${body.status.environment ?? "test"} mode). Local dev mode: the webhook endpoint is skipped because NEXT_PUBLIC_APP_URL is not public — Stripe events will not reach this app yet.`
          : `Stripe connected (${body.status.environment ?? "test"} mode). Webhook ready at ${body.status.webhookUrl}.`,
        error: false,
      });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Unable to connect Stripe.", error: true });
    } finally {
      setBusy(false);
    }
  }

  const fullyReady =
    status?.configured &&
    status.enabled &&
    status.webhookSecretSaved &&
    status.endpointRegistered &&
    status.eventsComplete;

  return (
    <Card className="rounded-3xl">
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle>Stripe connection</CardTitle>
            <CardDescription className="mt-1">
              Paste your Stripe secret key once — the webhook endpoint and signing secret are set up
              automatically. No .env changes needed.
            </CardDescription>
          </div>
          {fullyReady ? (
            <span className="flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5" /> Ready
            </span>
          ) : status?.configured ? (
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">
              Setup incomplete
            </span>
          ) : (
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              Not connected
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Checking connection…
          </p>
        )}

        {!loading && status && (
          <dl className="grid gap-2 rounded-2xl border border-slate-200/70 bg-slate-50/70 p-4 text-sm dark:border-slate-800 dark:bg-slate-950/40 sm:grid-cols-2">
            <div className="flex justify-between gap-3 sm:col-span-2">
              <dt className="text-muted-foreground">Secret key</dt>
              <dd className="font-medium">
                {status.configured ? `${status.keyHint} (${status.environment})` : "Not saved"}
              </dd>
            </div>
            <div className="flex justify-between gap-3 sm:col-span-2">
              <dt className="text-muted-foreground">Webhook endpoint</dt>
              <dd className="truncate font-medium" title={status.webhookUrl}>
                {status.endpointRegistered ? status.webhookUrl : "Not registered"}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Signing secret</dt>
              <dd className="font-medium">{status.webhookSecretSaved ? "Saved" : "Missing"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Billing events</dt>
              <dd className="font-medium">
                {status.eventsComplete
                  ? "All enabled"
                  : status.endpointRegistered
                    ? `${status.missingEvents.length} missing`
                    : "—"}
              </dd>
            </div>
          </dl>
        )}
        {status?.error && (
          <p
            role="alert"
            className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100"
          >
            {status.error}
          </p>
        )}

        <label className="block space-y-1 text-sm font-medium" htmlFor="stripe-secret-key">
          Stripe secret key
          <Input
            id="stripe-secret-key"
            type="password"
            autoComplete="new-password"
            placeholder={status?.configured ? "Saved — enter only to replace" : "sk_test_… or sk_live_…"}
            value={secretKey}
            onChange={(event) => setSecretKey(event.target.value)}
          />
        </label>

        <div className="flex flex-wrap gap-3">
          <Button disabled={busy || loading} onClick={() => void connect(Boolean(secretKey.trim()))}>
            {busy ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Webhook className="mr-2 h-4 w-4" aria-hidden="true" />
            )}
            {busy
              ? "Setting up…"
              : status?.localDevMode
                ? "Save key (webhook skipped locally)"
                : status?.configured
                  ? secretKey.trim()
                    ? "Save new key & set up webhook"
                    : "Re-run webhook setup"
                  : "Connect Stripe & set up webhook"}
          </Button>
          {status?.configured && (
            <Button variant="outline" disabled={busy || loading} onClick={() => void loadStatus()}>
              <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
              Refresh status
            </Button>
          )}
        </div>

        {message && (
          <p
            role={message.error ? "alert" : "status"}
            className={`text-xs ${message.error ? "text-destructive" : "text-emerald-700 dark:text-emerald-300"}`}
          >
            {message.text}
          </p>
        )}

        <p className="text-xs leading-5 text-muted-foreground">
          Users upgrade to Pro or Agency from Settings → Billing; Stripe Checkout and the webhook
          above share this connection. Set <code className="text-foreground">NEXT_PUBLIC_APP_URL</code>{" "}
          to your public HTTPS URL before going live so Stripe can reach the webhook.
        </p>
      </CardContent>
    </Card>
  );
}


