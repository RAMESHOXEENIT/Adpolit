"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  Loader2,
  CheckCircle2,
  CreditCard,
  Shield,
  ArrowRight,
  Wallet,
  Sparkles,
  Bot,
} from "lucide-react";

type GatewayInfo = {
  gateway: string;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
};

const PLAN_INFO: Record<string, { name: string; price: number; interval: string }> = {
  pro: { name: "Pro", price: 29, interval: "/mo" },
  agency: { name: "Agency", price: 99, interval: "/mo" },
};

const GATEWAY_CONFIG: Record<string, GatewayInfo> = {
  stripe: {
    gateway: "stripe",
    label: "Stripe",
    description: "Credit/Debit Card, Apple Pay, Google Pay",
    icon: CreditCard,
    color: "bg-slate-50 border-slate-200 text-slate-900",
  },
  razorpay: {
    gateway: "razorpay",
    label: "Razorpay",
    description: "UPI, Cards, Net Banking, Wallets",
    icon: Bot,
    color: "bg-blue-50 border-blue-200 text-blue-900",
  },
  paypal: {
    gateway: "paypal",
    label: "PayPal",
    description: "PayPal Balance, Cards, Bank",
    icon: CreditCard,
    color: "bg-slate-50 border-slate-200 text-slate-900",
  },
  cashfree: {
    gateway: "cashfree",
    label: "Cashfree",
    description: "UPI, Cards, Wallets, Net Banking",
    icon: Wallet,
    color: "bg-emerald-50 border-emerald-200 text-emerald-900",
  },
  payu: {
    gateway: "payu",
    label: "PayU",
    description: "UPI, Cards, Wallets, Net Banking",
    icon: Sparkles,
    color: "bg-purple-50 border-purple-200 text-purple-900",
  },
};

export default function CheckoutPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [gateways, setGateways] = useState<GatewayInfo[]>([]);
  const [selectedGateway, setSelectedGateway] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const planKey = (searchParams.get("plan") ?? "pro") as keyof typeof PLAN_INFO;
  const plan = PLAN_INFO[planKey] ?? PLAN_INFO.pro;

  const loadGateways = useCallback(async () => {
    try {
      const res = await fetch("/api/billing/gateways");
      const body = (await res.json()) as { gateways?: Array<{ gateway: string; enabled: boolean }>; error?: string };
      if (!res.ok || !body.gateways) throw new Error(body.error ?? "Unable to load gateways.");
      const enabled = body.gateways.filter((g) => g.enabled).map((g) => g.gateway);
      const mapped = enabled.map((g) => GATEWAY_CONFIG[g]).filter(Boolean) as GatewayInfo[];
      setGateways(mapped);
      if (!selectedGateway && mapped.length > 0) {
        setSelectedGateway(mapped[0].gateway);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load payment gateways.");
    }
  }, []);

  useEffect(() => {
    void loadGateways();
  }, [loadGateways]);

  const proceedCheckout = async () => {
    if (!selectedGateway) return;
    setBusy(selectedGateway);
    setError(null);
    try {
      const res = await fetch("/api/billing/checkout-gateway", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: planKey, gateway: selectedGateway }),
      });
      const body = (await res.json()) as { url?: string; order?: any; error?: string };
      if (!res.ok) throw new Error(body.error ?? `Checkout failed (${res.status})`);
      if (body.url) window.location.href = body.url;
      else if (body.order) router.push(`/checkout/pay?gateway=${selectedGateway}&orderId=${body.order.id}&plan=${planKey}`);
      else throw new Error(body.error ?? "No checkout URL returned");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed.");
    } finally { setBusy(null); }
  };

  if (gateways.length === 0) {
    return (
      <div className="max-w-2xl mx-auto py-12">
        <Card className="text-center">
          <CardHeader className="space-y-2">
            <CardTitle>No Payment Gateway Available</CardTitle>
            <CardDescription>Please contact the administrator to enable a payment gateway.</CardDescription>
          </CardHeader>
          <CardContent className="pt-6">
            <Button onClick={() => router.push("/settings/billing")} className="w-auto">
              Go to Billing Settings
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="mb-8 flex items-center justify-center gap-3 text-slate-900">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white/80 shadow-sm">
          <CreditCard className="h-4 w-4 text-slate-700" />
        </div>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Choose Payment Method</h1>
      </div>

      <div className="mx-auto max-w-2xl rounded-[28px] border border-slate-200/80 bg-white/75 p-6 shadow-[0_0_0_1px_rgba(148,163,184,0.08),0_18px_40px_-24px_rgba(15,23,42,0.22)] backdrop-blur-sm">
        <div className="mb-5">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-700">Payment Gateway</h2>
          <p className="mt-2 text-base text-slate-500">Select how you would like to pay for your subscription.</p>
        </div>

        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="space-y-3">
          {gateways.map((gw) => {
            const Icon = gw.icon;
            const isSelected = selectedGateway === gw.gateway;

            return (
              <button
                key={gw.gateway}
                type="button"
                onClick={() => setSelectedGateway(gw.gateway)}
                disabled={busy !== null}
                className={cn(
                  "relative flex w-full items-center justify-between rounded-2xl border-2 p-4 text-left transition-all duration-200",
                  isSelected
                    ? "border-sky-500 bg-sky-50/80 shadow-[0_0_0_1px_rgba(14,165,233,0.08)]"
                    : "border-slate-200 bg-slate-50/60 hover:border-sky-200 hover:bg-sky-50/40"
                )}
              >
                <div className="flex items-center gap-3">
                  <div className={cn("flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white", gw.color)}>
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="text-lg font-semibold text-slate-800">{gw.label}</div>
                    <div className="text-sm text-slate-500">{gw.description}</div>
                  </div>
                </div>

                <div
                  className={cn(
                    "flex h-6 w-6 items-center justify-center rounded-full border-2 bg-white transition-colors",
                    isSelected ? "border-sky-500 bg-sky-500 text-white" : "border-slate-300 text-transparent"
                  )}
                >
                  <CheckCircle2 className="h-4 w-4" />
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-base font-medium text-slate-600">
            <span>Plan:</span>
            <span className="rounded-md bg-sky-100 px-2 py-1 text-sky-700">{plan.name}</span>
          </div>

          <Button
            onClick={proceedCheckout}
            disabled={!selectedGateway || busy !== null}
            className="min-w-[220px] rounded-xl bg-brand-gradient px-5 text-base font-semibold text-white shadow-lg shadow-sky-500/25 hover:shadow-sky-500/30"
          >
            {busy !== null ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Processing…
              </>
            ) : (
              <>
                Pay with {selectedGateway ? GATEWAY_CONFIG[selectedGateway]?.label ?? selectedGateway : "gateway"}
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
