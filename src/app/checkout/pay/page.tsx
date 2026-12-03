"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";

export default function CheckoutPayPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const gateway = searchParams.get("gateway") ?? "razorpay";
  const orderId = searchParams.get("orderId") ?? "";
  const plan = searchParams.get("plan") ?? "pro";
  const [order, setOrder] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orderId) {
      setError("No order ID provided.");
      return;
    }
    setBusy(true);
    fetch(`/api/billing/checkout-confirm?orderId=${orderId}&gateway=${gateway}`)
      .then((r) => r.json())
      .then((data) => {
        setOrder(data);
        setBusy(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to load order.");
        setBusy(false);
      });
  }, [orderId, gateway]);

  if (busy && !order) {
    return (
      <div className="max-w-md mx-auto py-12 flex flex-col items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Preparing payment…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-md mx-auto py-12">
        <Card>
          <CardHeader><CardTitle>Payment Error</CardTitle></CardHeader>
          <CardContent className="pt-6"><p>{error}</p><Button onClick={() => router.push("/checkout")}>Try Again</Button></CardContent>
        </Card>
      </div>
    );
  }

  if (!order) return null;

  return (
    <div className="max-w-md mx-auto py-12">
      <Card>
        <CardHeader>
          <CardTitle>Complete Payment</CardTitle>
          <CardDescription>Pay {order.amount ? order.amount / 100 : 0} for the {plan} plan via {gateway}.</CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          <div className="mb-6 p-4 rounded-lg border border-border bg-muted">
            <p className="text-sm text-muted-foreground">Order ID</p>
            <p className="font-mono text-sm">{order.id}</p>
          </div>
          <Button onClick={() => window.location.href = order.payment_url ?? `/api/billing/razorpay-pay?orderId=${orderId}`} className="w-full bg-brand-gradient text-white shadow-md hover:shadow-lg">
            Pay Now via {gateway.charAt(0).toUpperCase() + gateway.slice(1)}
          </Button>
          <Button variant="outline" onClick={() => router.push("/checkout")} className="mt-3 w-full">Cancel</Button>
        </CardContent>
      </Card>
    </div>
  );
}
