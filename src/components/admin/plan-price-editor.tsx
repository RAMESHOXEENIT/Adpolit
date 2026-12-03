"use client";

import { useState } from "react";
import { ArrowUpRight, BriefcaseBusiness, Check, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { PaidPlanId, PlanId } from "@/lib/billing/stripe";
import type { EditablePlanLimits } from "@/lib/billing/plans";

export function PlanPriceEditor({
  prices,
  limits,
  storageAvailable,
}: {
  prices: Record<PaidPlanId, number>;
  limits: Record<PlanId, EditablePlanLimits>;
  storageAvailable: boolean;
}) {
  const [displayPrices, setDisplayPrices] = useState(prices);
  const [values, setValues] = useState<Record<PaidPlanId, string>>({
    pro: String(prices.pro),
    agency: String(prices.agency),
  });
  const [saving, setSaving] = useState<PaidPlanId | null>(null);
  const [limitValues, setLimitValues] = useState<Record<PlanId, EditablePlanLimits>>(limits);
  const [savingLimits, setSavingLimits] = useState<PlanId | null>(null);
  const [limitMessage, setLimitMessage] = useState<{ plan: PlanId; text: string; error: boolean } | null>(null);
  const [message, setMessage] = useState<{ plan: PaidPlanId; text: string; error: boolean } | null>(null);

  async function save(plan: PaidPlanId) {
    const monthlyPriceUsd = Number(values[plan]);
    setSaving(plan);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/billing/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, monthlyPriceUsd }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Unable to update plan price.");
      setDisplayPrices((current) => ({ ...current, [plan]: monthlyPriceUsd }));
      setMessage({
        plan,
        text: `${plan === "pro" ? "Pro" : "Agency"} price updated. New checkouts will use the new amount.`,
        error: false,
      });
    } catch (error) {
      setMessage({
        plan,
        text: error instanceof Error ? error.message : "Unable to update plan price.",
        error: true,
      });
    } finally {
      setSaving(null);
    }
  }

  async function saveLimits(plan: PlanId) {
    setSavingLimits(plan);
    setLimitMessage(null);
    try {
      const response = await fetch("/api/admin/billing/configuration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, ...limitValues[plan] }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Unable to update plan limits.");
      setLimitMessage({ plan, text: `${plan[0].toUpperCase()}${plan.slice(1)} limits updated.`, error: false });
    } catch (error) {
      setLimitMessage({
        plan,
        text: error instanceof Error ? error.message : "Unable to update plan limits.",
        error: true,
      });
    } finally {
      setSavingLimits(null);
    }
  }

  return (
    <div className="space-y-4">
      {!storageAvailable && (
        <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
          Apply Supabase migrations 0012, 0017, and 0019 before editing prices or plan limits.
        </p>
      )}
      <div className="grid gap-5 xl:grid-cols-2">
        {(["pro", "agency"] as const).map((plan) => (
          <Card key={plan} className="overflow-hidden rounded-3xl border-slate-200/80 bg-white/90 shadow-sm transition-shadow hover:shadow-xl hover:shadow-slate-900/5 dark:border-slate-800 dark:bg-slate-900/80">
            <CardHeader className="border-b border-slate-100 bg-slate-50/70 p-5 dark:border-slate-800 dark:bg-slate-950/40 sm:p-6">
              <div className="flex items-start justify-between">
                <div className={`flex h-11 w-11 items-center justify-center rounded-2xl ${plan === "pro" ? "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300" : "bg-cyan-100 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300"}`}>
                  {plan === "pro" ? <Sparkles className="h-5 w-5" /> : <BriefcaseBusiness className="h-5 w-5" />}
                </div>
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
                  Live price
                </span>
              </div>
              <CardTitle className="mt-4 text-xl">{plan === "pro" ? "Pro" : "Agency"}</CardTitle>
              <CardDescription className="mt-1">
                <span className="text-3xl font-bold tracking-tight text-slate-950 dark:text-white">${displayPrices[plan]}</span>
                <span className="ml-1">USD / month</span>
              </CardDescription>
            </CardHeader>
            <CardContent className="p-5 sm:p-6">
              <form
                className="flex flex-col gap-3 sm:flex-row sm:items-end"
                onSubmit={(event) => {
                  event.preventDefault();
                  void save(plan);
                }}
              >
                <label className="flex-1 space-y-2 text-sm font-medium" htmlFor={`${plan}-price`}>
                  Set new monthly price (USD)
                  <Input
                    id={`${plan}-price`}
                    type="number"
                    min={1}
                    max={100000}
                    step={1}
                    required
                    value={values[plan]}
                    onChange={(event) =>
                      setValues((current) => ({ ...current, [plan]: event.target.value }))
                    }
                  />
                </label>
                <Button
                  type="submit"
                  disabled={!storageAvailable || saving !== null}
                >
                  {saving === plan ? "Saving…" : "Update price"}
                  {saving !== plan && <ArrowUpRight className="ml-1 h-4 w-4" />}
                </Button>
              </form>
              {message?.plan === plan && (
                <p
                  role={message.error ? "alert" : "status"}
                  className={`mt-4 flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm ${message.error ? "bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300" : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300"}`}
                >
                  {!message.error && <Check className="mt-0.5 h-4 w-4 shrink-0" />}
                  {message.text}
                </p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
      <section className="space-y-4 pt-2">
        <div>
          <h3 className="text-xl font-semibold tracking-tight">Plan entitlements</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Set usage limits enforced across AI requests, account connections, reports, and data history.
          </p>
        </div>
        <div className="grid gap-5 xl:grid-cols-3">
          {(["free", "pro", "agency"] as const).map((plan) => (
            <Card key={plan} className="rounded-3xl">
              <CardHeader className="pb-3">
                <CardTitle className="capitalize">{plan} plan limits</CardTitle>
                <CardDescription>Changes apply to existing workspaces on this plan.</CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  className="space-y-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void saveLimits(plan);
                  }}
                >
                  {([
                    ["aiTokensPerMonth", "AI tokens per month", 0, 1000000000],
                    ["connectedAccounts", "Connected ad accounts", 0, 10000],
                    ["reportsPerMonth", "Reports per month", 0, 100000],
                    ["dataHistoryDays", "Data history (days)", 1, 3650],
                    ["visibilityAuditsPerMonth", "Visibility audits per month", 0, 100000],
                    ["visibilityAuditAiPerMonth", "AI explanations per month", 0, 100000],
                  ] as const).map(([key, label, min, max]) => (
                    <label key={key} className="block space-y-1 text-sm font-medium">
                      {label}
                      <Input
                        type="number"
                        min={min}
                        max={max}
                        step={1}
                        required
                        value={limitValues[plan][key]}
                        onChange={(event) =>
                          setLimitValues((current) => ({
                            ...current,
                            [plan]: {
                              ...current[plan],
                              [key]: Number(event.target.value),
                            },
                          }))
                        }
                      />
                    </label>
                  ))}
                  <Button type="submit" className="w-full" disabled={!storageAvailable || savingLimits !== null}>
                    {savingLimits === plan ? "Saving limits…" : `Save ${plan} limits`}
                  </Button>
                </form>
                {limitMessage?.plan === plan && (
                  <p
                    role={limitMessage.error ? "alert" : "status"}
                    className={`mt-3 rounded-xl px-3 py-2 text-sm ${limitMessage.error ? "bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300" : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300"}`}
                  >
                    {limitMessage.text}
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
      <p className="rounded-2xl border border-slate-200/80 bg-white/60 px-4 py-3 text-sm leading-6 text-muted-foreground dark:border-slate-800 dark:bg-slate-900/50">
        Prices save to the platform independently of payment gateway credentials. Stripe recurring prices are created or refreshed when a customer starts checkout; existing subscribers keep their current billing amount.
      </p>
    </div>
  );
}
