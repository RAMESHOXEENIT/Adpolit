"use client";

import { useEffect, useState } from "react";
import { Check, KeyRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type FieldName = "clientId" | "clientSecret" | "developerToken";
type Notice = { text: string; error: boolean } | null;

export function MicrosoftAdsConnect() {
  const [configured, setConfigured] = useState(false);
  const [values, setValues] = useState<Record<FieldName, string>>({
    clientId: "",
    clientSecret: "",
    developerToken: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [callbackUri, setCallbackUri] = useState("");

  useEffect(() => {
    setCallbackUri(`${window.location.origin}/api/auth/microsoft/callback`);
    void fetch("/api/connections/microsoft/credentials")
      .then(async (response) => {
        const body = (await response.json()) as { configured?: boolean; redirectUri?: string; error?: string };
        if (!response.ok) throw new Error(body.error ?? "Unable to check Microsoft Ads settings.");
        setConfigured(Boolean(body.configured));
        if (body.redirectUri) setCallbackUri(body.redirectUri);
      })
      .catch((error: unknown) => {
        setNotice({ text: error instanceof Error ? error.message : "Unable to check Microsoft Ads settings.", error: true });
      })
      .finally(() => setLoading(false));
  }, []);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const response = await fetch("/api/connections/microsoft/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const body = (await response.json()) as { configured?: boolean; error?: string };
      if (!response.ok) throw new Error(body.error ?? "Unable to save Microsoft Ads settings.");
      setConfigured(Boolean(body.configured));
      setValues({ clientId: "", clientSecret: "", developerToken: "" });
      setNotice({ text: "Your Microsoft Ads credentials were encrypted and saved.", error: false });
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : "Unable to save Microsoft Ads settings.", error: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-muted-foreground dark:bg-slate-950">
        <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
        Add your Microsoft OAuth client ID, client secret, and Advertising developer token.
        Values are encrypted and never shown again. Register this redirect URI in your Microsoft app:
        <code className="ml-1 break-all text-foreground">{callbackUri || "/api/auth/microsoft/callback"}</code>
      </div>
      {configured && (
        <p className="text-xs text-muted-foreground">
          Updating these credentials affects new connections. Reconnect any existing Microsoft Ads account to switch it to the updated credentials.
        </p>
      )}
      <form onSubmit={(event) => void save(event)} className="space-y-3">
        <label className="block space-y-1 text-sm font-medium">
          Microsoft OAuth client ID
          <Input
            autoComplete="off"
            value={values.clientId}
            onChange={(event) => setValues((current) => ({ ...current, clientId: event.target.value }))}
            placeholder={configured ? "Saved — enter only to replace" : "Client ID"}
            required={!configured}
          />
        </label>
        <label className="block space-y-1 text-sm font-medium">
          Microsoft OAuth client secret
          <Input
            type="password"
            autoComplete="new-password"
            value={values.clientSecret}
            onChange={(event) => setValues((current) => ({ ...current, clientSecret: event.target.value }))}
            placeholder={configured ? "Saved — enter only to replace" : "Client secret"}
            required={!configured}
          />
        </label>
        <label className="block space-y-1 text-sm font-medium">
          Microsoft Advertising developer token
          <Input
            type="password"
            autoComplete="new-password"
            value={values.developerToken}
            onChange={(event) => setValues((current) => ({ ...current, developerToken: event.target.value }))}
            placeholder={configured ? "Saved — enter only to replace" : "Developer token"}
            required={!configured}
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="outline" disabled={saving || loading}>
            {saving ? "Saving…" : configured ? "Update my credentials" : "Save my credentials"}
          </Button>
          {configured && (
            <Button asChild disabled={saving || loading}>
              <a href="/api/auth/microsoft">Connect my Microsoft Ads account</a>
            </Button>
          )}
        </div>
      </form>
      {loading && <p className="text-xs text-muted-foreground">Checking your saved settings…</p>}
      {notice && (
        <p
          role={notice.error ? "alert" : "status"}
          className={`flex items-start gap-2 text-xs ${notice.error ? "text-destructive" : "text-emerald-700 dark:text-emerald-300"}`}
        >
          {!notice.error && <Check className="h-4 w-4 shrink-0" />}
          {notice.text}
        </p>
      )}
    </div>
  );
}
