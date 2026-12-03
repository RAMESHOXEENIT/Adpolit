"use client";

import { useState } from "react";
import { FlaskConical, Loader2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { PlanId } from "@/lib/billing/stripe";

/**
 * Development-only subscription simulator (owner only).
 * Writes the same billing_customers row the Stripe webhook would, so plan
 * limits and both dashboards can be tested without a public webhook URL.
 */
export function DevPlanSimulator({ currentPlan }: { currentPlan: PlanId }) {
  const [busy, setBusy] = useState<PlanId | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  async function simulate(plan: PlanId) {
    setBusy(plan);
    setMessage(null);
    try {
      const response = await fetch("/api/billing/dev-simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const body = (await response.json()) as { success?: boolean; plan?: string; error?: string };
      if (!response.ok || !body.success) throw new Error(body.error ?? "Unable to simulate the plan.");
      setMessage({ text: `Workspace is now on the ${body.plan} plan (simulated). Refreshing…`, error: false });
      // Reload so the server-rendered page (usage limits, current plan) reflects it.
      window.location.reload();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Unable to simulate the plan.", error: true });
      setBusy(null);
    }
  }

  return (
    <Card className="rounded-3xl border-dashed border-amber-300 bg-amber-50/50 dark:border-amber-800 dark:bg-amber-950/20">
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <FlaskConical className="h-4 w-4" aria-hidden="true" />
              Plan simulator
              <Badge variant="outline" className="border-amber-400 text-amber-700 dark:text-amber-300">
                dev only
              </Badge>
            </CardTitle>
            <CardDescription className="mt-1">
              Simulates a successful Stripe checkout without payments or a webhook — the same
              <code className="mx-1 rounded bg-amber-100 px-1 dark:bg-amber-900/40">billing_customers</code>
              row is written, so plan limits here and the admin dashboard both update.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-3">
          {(["pro", "agency", "free"] as const).map((plan) => (
            <Button
              key={plan}
              size="sm"
              variant={plan === currentPlan ? "secondary" : "outline"}
              disabled={busy !== null}
              onClick={() => void simulate(plan)}
            >
              {busy === plan && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              {plan === currentPlan ? `Re-activate ${plan}` : `Set ${plan}`}
            </Button>
          ))}
        </div>
        {message && (
          <p
            role={message.error ? "alert" : "status"}
            className={`text-xs ${message.error ? "text-destructive" : "text-emerald-700 dark:text-emerald-300"}`}
          >
            {message.text}
          </p>
        )}
      </CardContent>
    </Card>
  );
}