"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { PaidPlanId, PlanId } from "@/lib/billing/stripe";

/** Module 35 — open a Stripe checkout session (owner only). */
export function BillingButton({
  enabled,
  currentPlan,
  targetPlan,
  selectedPlan,
  className,
}: {
  enabled: boolean;
  currentPlan: PlanId;
  targetPlan?: PaidPlanId;
  selectedPlan?: PaidPlanId | null;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openCheckout() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(currentPlan !== "free" ? "/api/billing/portal" : "/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        ...(currentPlan === "free" && targetPlan
          ? { body: JSON.stringify({ plan: targetPlan }) }
          : {}),
      });
      const body = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !body.url) throw new Error(body.error ?? "Unable to start checkout");
      window.location.href = body.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  if (!enabled) {
    return (
      <Button variant="outline" className={className} disabled>
        Billing unavailable
      </Button>
    );
  }

  return (
    <div className="flex w-full flex-col gap-2">
      <Button
        onClick={openCheckout}
        disabled={busy}
        className={`w-full rounded-xl bg-brand-gradient text-white shadow-md shadow-sky-600/15 hover:brightness-110 ${className ?? ""}`}
      >
        {busy
          ? "Redirecting…"
          : currentPlan !== "free"
            ? "Manage billing"
            : targetPlan === selectedPlan
              ? `Continue with ${targetPlan === "agency" ? "Agency" : "Pro"}`
            : `Choose ${targetPlan === "agency" ? "Agency" : "Pro"}`}
      </Button>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
