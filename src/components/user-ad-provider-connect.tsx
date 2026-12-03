"use client";

import { useEffect, useState } from "react";
import { Check, KeyRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Provider = "google" | "meta";
type Field = { name: string; label: string; secret?: boolean };
type Notice = { text: string; error: boolean } | null;

const PROVIDERS: Record<Provider, { label: string; fields: Field[] }> = {
  google: {
    label: "Google Ads",
    fields: [
      { name: "clientId", label: "Google OAuth client ID" },
      { name: "clientSecret", label: "Google OAuth client secret", secret: true },
      { name: "developerToken", label: "Google Ads developer token", secret: true },
      { name: "loginCustomerId", label: "Manager customer ID (optional)" },
    ],
  },
  meta: {
    label: "Meta Ads",
    fields: [
      { name: "appId", label: "Meta app ID" },
      { name: "appSecret", label: "Meta app secret", secret: true },
    ],
  },
};

export function UserAdProviderConnect({ provider }: { provider: Provider }) {
  const definition = PROVIDERS[provider];
  const [configured, setConfigured] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [callbackUri, setCallbackUri] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  useEffect(() => {
    void fetch(`/api/connections/${provider}/credentials`)
      .then(async (response) => {
        const body = (await response.json()) as {
          configured?: boolean;
          redirectUri?: string;
          error?: string;
        };
        if (!response.ok) throw new Error(body.error ?? `Unable to load ${definition.label} settings.`);
        setConfigured(Boolean(body.configured));
        setCallbackUri(body.redirectUri ?? "");
      })
      .catch((error: unknown) => {
        setNotice({
          text: error instanceof Error ? error.message : `Unable to load ${definition.label} settings.`,
          error: true,
        });
      })
      .finally(() => setLoading(false));
  }, [definition.label, provider]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const response = await fetch(`/api/connections/${provider}/credentials`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const body = (await response.json()) as { configured?: boolean; error?: string };
      if (!response.ok) throw new Error(body.error ?? `Unable to save ${definition.label} settings.`);
      setConfigured(Boolean(body.configured));
      setValues({});
      setNotice({
        text: `${definition.label} credentials encrypted and saved.`,
        error: false,
      });
    } catch (error) {
      setNotice({
        text: error instanceof Error ? error.message : `Unable to save ${definition.label} settings.`,
        error: true,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-muted-foreground dark:bg-slate-950">
        <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
        Enter your own {definition.label} app credentials. Values are encrypted and never shown
        again. Register this callback URI in your provider app:
        <code className="break-all text-foreground">{callbackUri || `Loading ${definition.label} callback…`}</code>
      </div>
      {configured && (
        <p className="text-xs text-muted-foreground">
          To change a saved value, enter its replacement; leave fields blank to keep their saved
          values. Reconnect after changing credentials.
        </p>
      )}
      <form onSubmit={(event) => void save(event)} className="space-y-3">
        {definition.fields.map((field) => (
          <label key={field.name} className="block space-y-1 text-sm font-medium">
            {field.label}
            <Input
              type={field.secret ? "password" : "text"}
              autoComplete={field.secret ? "new-password" : "off"}
              value={values[field.name] ?? ""}
              placeholder={configured ? "Saved — enter only to replace" : field.label}
              required={!configured && field.name !== "loginCustomerId"}
              onChange={(event) =>
                setValues((current) => ({ ...current, [field.name]: event.target.value }))
              }
            />
          </label>
        ))}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" variant="outline" disabled={loading || saving}>
            {saving ? "Saving…" : configured ? "Update my credentials" : "Save my credentials"}
          </Button>
          {configured && (
            <Button asChild disabled={loading || saving}>
              <a href={`/api/auth/${provider}`}>Connect my {definition.label} account</a>
            </Button>
          )}
        </div>
      </form>
      {loading && <p className="text-xs text-muted-foreground">Checking saved settings…</p>}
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
