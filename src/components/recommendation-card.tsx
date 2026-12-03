"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Recommendation } from "@/types/database";

const DECISIONS = [
  { key: "accepted", label: "Accept", icon: Check },
  { key: "dismissed", label: "Dismiss", icon: X },
] as const;

export function RecommendationCard({
  recommendation,
  canDecide,
}: {
  recommendation: Recommendation;
  canDecide: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(recommendation.status);
  const [error, setError] = useState<string | null>(null);
  const evidence = Array.isArray(recommendation.evidence)
    ? recommendation.evidence.filter((item): item is string => typeof item === "string")
    : [];

  async function decide(decision: (typeof DECISIONS)[number]["key"]) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: recommendation.id, decision }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Unable to update this recommendation.");
      setStatus(decision);
      router.refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to update this recommendation.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <CardTitle className="text-base">{recommendation.title}</CardTitle>
          <div className="flex gap-1.5">
            <Badge
              variant={
                recommendation.risk === "critical"
                  ? "destructive"
                  : recommendation.risk === "warning"
                    ? "warning"
                    : "secondary"
              }
              className="capitalize"
            >
              {recommendation.risk} risk
            </Badge>
            <Badge variant="outline" className="capitalize">
              {recommendation.confidence} confidence
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm leading-6 text-foreground">{recommendation.recommendation}</p>

        <details className="rounded-xl border border-border/70 bg-muted/30 px-4 py-3">
          <summary className="cursor-pointer text-sm font-medium text-foreground">
            Why this suggestion?
          </summary>
          <div className="mt-3 space-y-3 text-sm text-muted-foreground">
            <p>{recommendation.problem}</p>
            {evidence.length > 0 && (
              <ul className="list-inside list-disc space-y-1">
                {evidence.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}
              </ul>
            )}
            <p>
              <span className="font-medium text-foreground">Possible cause:</span>{" "}
              {recommendation.possible_cause}
            </p>
          </div>
        </details>

        {status === "open" && canDecide ? (
          <div className="flex flex-wrap gap-2">
            {DECISIONS.map(({ key, label, icon: Icon }) => (
              <Button
                key={key}
                size="sm"
                variant={key === "accepted" ? "default" : "outline"}
                disabled={busy}
                onClick={() => void decide(key)}
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon />}
                {label}
              </Button>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Status: <span className="font-medium capitalize text-foreground">{status}</span>
            {status === "accepted" && " — this does not change your campaigns."}
          </p>
        )}

        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}
