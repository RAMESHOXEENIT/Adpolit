"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";

const TYPES = [
  { key: "weekly", label: "Weekly" },
  { key: "monthly", label: "Monthly" },
  { key: "campaign", label: "Campaign" },
  { key: "lead_generation", label: "Lead generation" },
  { key: "executive", label: "Executive" },
  { key: "custom", label: "Custom" },
];

/** Module 31 — trigger report generation. */
export function ReportGenerator() {
  const router = useRouter();
  const [type, setType] = useState("weekly");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? "Failed");
      }
      router.refresh();
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <select
        className="flex h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-sm"
        value={type}
        onChange={(e) => setType(e.target.value)}
        aria-label="Report type"
      >
        {TYPES.map((t) => (
          <option key={t.key} value={t.key}>
            {t.label}
          </option>
        ))}
      </select>
      <Button onClick={generate} disabled={busy}>
        {busy ? "Generating…" : "Generate"}
      </Button>
      {error && <span className="text-sm text-destructive">{error}</span>}
    </div>
  );
}
