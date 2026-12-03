"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

/**
 * Module 35 — Open the Stripe Customer Portal (owner only).
 *
 * Calls POST /api/billing/portal which returns a Stripe Billing Portal URL,
 * then navigates the browser there so the customer can manage their
 * subscription, payment method, and invoices directly in Stripe.
 */
export function ManageBillingButton({
  disabled,
  onError,
  label = "Manage billing in Stripe",
  className,
}: {
  disabled?: boolean;
  onError?: (message: string) => void;
  label?: string;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);

  async function openPortal() {
    setBusy(true);
    try {
      const res = await fetch("/api/billing/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const body = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !body.url) {
        throw new Error(body.error ?? "Unable to open billing portal.");
      }
      window.location.href = body.url;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      onError?.(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      onClick={openPortal}
      disabled={disabled || busy}
      className={
        className ??
        "w-full rounded-xl border border-brand/50 bg-brand-gradient/10 text-brand shadow-sm hover:bg-brand-gradient/20"
      }
    >
      {busy ? "Opening portal…" : label}
    </Button>
  );
}