"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * Module 35 — User-facing subscription actions (owner only).
 *
 * Cancel / pause / resume the caller's own workspace subscription via
 * POST /api/billing/subscription-action. Cancel is destructive (confirm dialog);
 * pause/resume toggle billing without ending the subscription.
 */
type Action = "cancel" | "pause" | "resume";

export function SubscriptionActions({
  organizationId,
  status,
  paused,
}: {
  organizationId: string;
  status: string;
  paused: boolean;
}) {
  const [busy, setBusy] = useState<Action | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  const manageable = status === "active" || status === "trialing";
  const canceled = status === "canceled";

  async function act(action: Action) {
    if (
      action === "cancel" &&
      !window.confirm(
        "Cancel this subscription immediately? The workspace returns to the Free plan and Stripe stops billing.",
      )
    ) {
      return;
    }
    setBusy(action);
    setMessage(null);
    try {
      const response = await fetch("/api/billing/subscription-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const body = (await response.json()) as {
        ok?: boolean;
        error?: string;
        syncedWithStripe?: boolean;
      };
      if (!response.ok || !body.ok) throw new Error(body.error ?? `Unable to ${action} the subscription.`);
      setMessage({
        text:
          `${action === "cancel" ? "Canceled" : action === "pause" ? "Paused" : "Resumed"}.` +
          (body.syncedWithStripe ? " Stripe notified." : " Local record only (no Stripe subscription)."),
        error: false,
      });
      // Reload so the server-rendered page reflects the new state.
      window.location.reload();
    } catch (error) {
      setMessage({
        text: error instanceof Error ? error.message : `Unable to ${action}.`,
        error: true,
      });
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-1.5">
        {manageable && (
          <Button
            size="sm"
            variant="outline"
            disabled={busy !== null}
            onClick={() => void act(paused ? "resume" : "pause")}
          >
            {busy === (paused ? "resume" : "pause") && (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            )}
            {paused ? "Resume" : "Pause"}
          </Button>
        )}
        {!canceled && (
          <Button
            size="sm"
            variant="destructive"
            disabled={busy !== null}
            onClick={() => void act("cancel")}
          >
            {busy === "cancel" && (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            )}
            Unsubscribe
          </Button>
        )}
      </div>
      {message && (
        <p
          role={message.error ? "alert" : "status"}
          className={`max-w-[16rem] text-right text-xs ${message.error ? "text-destructive" : "text-emerald-700 dark:text-emerald-300"}`}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}
