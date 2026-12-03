"use client";

import { useEffect, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { CreditCard, Bot, CreditCard as PaypalIcon, Wallet, Sparkles } from "lucide-react";
import type { PaymentGateway } from "@/lib/billing/gateways";

/** The API returns gateway objects, not plain strings. Extract the gateway name. */
interface GatewayRow {
  gateway: PaymentGateway;
  enabled: boolean;
  configured: boolean;
  environment: string;
}

const GATEWAY_ICONS: Record<PaymentGateway, React.ComponentType<{ className?: string }>> = {
  stripe: CreditCard,
  razorpay: Bot,
  paypal: PaypalIcon,
  cashfree: Wallet,
  payu: Sparkles,
};

const FALLBACK_ICON: React.ComponentType<{ className?: string }> = CreditCard;

const GATEWAY_LABELS: Record<PaymentGateway, string> = {
  stripe: "Stripe",
  razorpay: "Razorpay",
  paypal: "PayPal",
  cashfree: "Cashfree",
  payu: "PayU",
};

const GATEWAY_DESCRIPTIONS: Record<PaymentGateway, string> = {
  stripe: "Pay with credit/debit card via Stripe",
  razorpay: "Pay with Razorpay (UPI, cards, wallets)",
  paypal: "Pay with PayPal",
  cashfree: "Pay with Cashfree",
  payu: "Pay with PayU",
};

interface PaymentGatewaySelectorProps {
  currentPlan: string;
  targetPlan: string;
  className?: string;
}

export function PaymentGatewaySelector({
  currentPlan,
  targetPlan,
  className,
}: PaymentGatewaySelectorProps) {
  const [gateways, setGateways] = useState<PaymentGateway[]>([]);
  const [selectedGateway, setSelectedGateway] = useState<PaymentGateway | null>(null);
  const [busy, setBusy] = useState<PaymentGateway | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadGateways = useCallback(async () => {
    try {
      const response = await fetch("/api/billing/gateways");
      const body = (await response.json()) as { gateways?: GatewayRow[]; error?: string };
      if (!response.ok || !body.gateways) throw new Error(body.error ?? "Unable to load gateways.");
      const enabledGateways = body.gateways
        .filter((row) => row.enabled)
        .map((row) => row.gateway);
      setGateways(enabledGateways);
      if (!selectedGateway && enabledGateways.length > 0) {
        setSelectedGateway(enabledGateways[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load payment gateways.");
    }
  }, []);

  useEffect(() => {
    void loadGateways();
  }, [loadGateways]);

  async function openCheckout() {
    if (!selectedGateway) return;
    setBusy(selectedGateway);
    setError(null);
    try {
      const res = await fetch("/api/billing/checkout-gateway", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: targetPlan, gateway: selectedGateway }),
      });
      const body = (await res.json()) as { url?: string; error?: string; gateway?: string };
      if (!res.ok || !body.url) throw new Error(body.error ?? "Unable to start checkout");
      window.location.href = body.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to start checkout.");
    } finally {
      setBusy(null);
    }
  }

  if (gateways.length === 0) {
    return (
      <div className={className}>
        <p className="text-xs text-muted-foreground">No payment gateways are currently enabled.</p>
      </div>
    );
  }

  // Single gateway — proceed directly without showing a selector
  if (gateways.length === 1) {
    const onlyGateway = gateways[0];
    const Icon = GATEWAY_ICONS[onlyGateway] ?? FALLBACK_ICON;
    return (
      <div className={className ?? "flex w-full flex-col gap-2"}>
        <Button
          onClick={openCheckout}
          disabled={busy !== null}
          className={`w-full rounded-xl bg-brand-gradient text-white shadow-md shadow-sky-600/15 hover:brightness-110 flex items-center justify-center gap-2`}
        >
          {busy === onlyGateway && <Loader2Inline className="mr-2 h-4 w-4 animate-spin" />}
          <Icon className="h-4 w-4" aria-hidden="true" />
          {currentPlan !== "free" ? "Manage billing" : `Continue with ${GATEWAY_LABELS[onlyGateway] ?? onlyGateway}`}
        </Button>
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
    );
  }

  // Multiple gateways — show selection cards
  return (
    <div className={className ?? "space-y-4"}>
      <Card className="rounded-3xl border-slate-200/80 bg-white/85 dark:border-slate-800 dark:bg-slate-900/80">
        <CardHeader>
          <CardTitle className="text-lg">Choose payment method</CardTitle>
          <CardDescription>Select how you'd like to pay for your subscription.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {gateways.map((gateway) => {
            const Icon = GATEWAY_ICONS[gateway] ?? FALLBACK_ICON;
            const isSelected = selectedGateway === gateway;
            return (
              <Button
                key={gateway}
                variant={isSelected ? "default" : "outline"}
                onClick={() => setSelectedGateway(gateway)}
                className={cn(
                  "w-full flex flex-col items-center gap-2 rounded-xl border-2",
                  isSelected
                    ? "border-brand bg-brand-gradient/10 text-brand"
                    : "border-input hover:border-brand/50"
                )}
              >
                <Icon className="h-6 w-6" aria-hidden="true" />
                <span className="text-sm font-medium">{GATEWAY_LABELS[gateway] ?? gateway}</span>
                <span className="text-xs text-muted-foreground">{GATEWAY_DESCRIPTIONS[gateway] ?? ""}</span>
                {isSelected && <CheckIcon className="h-4 w-4 text-brand" />}
              </Button>
            );
          })}
        </CardContent>
      </Card>

      <div className="flex w-full flex-col gap-2">
        <Button
          onClick={openCheckout}
          disabled={!selectedGateway || busy !== null}
          className={`w-full rounded-xl bg-brand-gradient text-white shadow-md shadow-sky-600/15 hover:brightness-110 flex items-center justify-center gap-2`}
        >
          {busy !== null && <Loader2Inline className="mr-2 h-4 w-4 animate-spin" />}
          {selectedGateway ? (
            <>
              <Wallet className="h-4 w-4" aria-hidden="true" />
              {currentPlan !== "free" ? "Manage billing" : `Continue with ${GATEWAY_LABELS[selectedGateway] ?? selectedGateway}`}
            </>
          ) : (
            "Select a payment method"
          )}
        </Button>
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
    </div>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <polyline points="20 6 9 17 4 12"></polyline>
    </svg>
  );
}

function Loader2Inline({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <line x1="12" y1="2" x2="12" y2="24"></line>
      <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2"></path>
      <line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line>
      <path d="M16.24 16.24a10 10 0 1 0-14.48 0"></path>
      <line x1="16.24" y1="7.76" x2="7.76" y2="16.24"></line>
    </svg>
  );
}