"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { OpenAiApiKeyStatus } from "@/lib/ai/platform-credentials";

export function OpenAiApiKeySettings({
  initialStatus,
  activeProvider,
}: {
  initialStatus: OpenAiApiKeyStatus;
  activeProvider: string;
}) {
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus);
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/ai-credentials", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey }),
      });
      const result = (await response.json()) as {
        status?: OpenAiApiKeyStatus;
        error?: string;
      };
      if (!response.ok || !result.status) {
        throw new Error(result.error ?? "Unable to save the OpenAI API key.");
      }
      setStatus(result.status);
      setApiKey("");
      setNotice("OpenAI API key saved securely.");
      router.refresh();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save the OpenAI API key.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/ai-credentials", { method: "DELETE" });
      const result = (await response.json()) as {
        status?: OpenAiApiKeyStatus;
        error?: string;
      };
      if (!response.ok || !result.status) {
        throw new Error(result.error ?? "Unable to remove the saved OpenAI API key.");
      }
      setStatus(result.status);
      setNotice("Saved OpenAI key removed. The environment key will be used if configured.");
      router.refresh();
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Unable to remove the saved OpenAI API key.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="h-5 w-5" aria-hidden="true" />
          OpenAI platform API key
        </CardTitle>
        <CardDescription>
          Add or replace the key used by platform AI features. The key is encrypted before it is
          stored and is never shown again.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="rounded-xl border bg-muted/40 p-4 text-sm">
          <p>
            <span className="font-medium">Current status:</span>{" "}
            {status.source === "admin"
              ? "Using the saved admin key"
              : status.source === "environment"
                ? "Using the AI_API_KEY environment variable"
                : "No OpenAI API key configured"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Active provider: {activeProvider}
            {status.updatedAt ? ` · Last updated ${new Date(status.updatedAt).toLocaleString()}` : ""}
          </p>
        </div>

        {activeProvider === "anthropic" && (
          <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
            OpenAI is not the selected provider. This key will be used after the deployment
            provider is set to OpenAI.
          </p>
        )}

        {!status.storageAvailable && (
          <p className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive" role="alert">
            Apply Supabase migration 0022_platform_ai_credentials.sql before saving a platform key.
          </p>
        )}

        <form onSubmit={save} className="space-y-3">
          <label htmlFor="openai-api-key" className="block space-y-2 text-sm font-medium">
            OpenAI secret key
            <Input
              id="openai-api-key"
              type="password"
              autoComplete="new-password"
              maxLength={2048}
              placeholder={status.source === "admin" ? "Saved — enter a new key to replace" : "sk-…"}
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              disabled={!status.storageAvailable || busy}
            />
          </label>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={!status.storageAvailable || busy || !apiKey.trim()}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              {busy ? "Saving…" : status.source === "admin" ? "Replace API key" : "Save API key"}
            </Button>
            {status.source === "admin" && (
              <Button type="button" variant="outline" onClick={() => void remove()} disabled={busy}>
                {busy ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
                )}
                Remove saved key
              </Button>
            )}
          </div>
        </form>

        {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        {notice && <p className="text-sm text-emerald-700" role="status">{notice}</p>}
      </CardContent>
    </Card>
  );
}
