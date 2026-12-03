"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";

/** Module 39 — Client component to trigger a visibility audit. */
export function VisibilityAuditGenerator() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function audit() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/visibility-audits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? "Failed to run audit");
      }
      router.refresh();
      setUrl("");
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <input
        type="url"
        placeholder="https://example.com"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        className="flex h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-sm w-[260px]"
        aria-label="Website URL"
      />
      <Button onClick={audit} disabled={busy || !url}>
        {busy ? "Scanning…" : "Audit"}
      </Button>
      {error && <span className="text-sm text-destructive">{error}</span>}
    </div>
  );
}