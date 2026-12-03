"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface VisibilityAuditAiExplainProps {
  auditId: string;
  auditScore: number;
  auditStatus: string;
  quota?: { used: number; total: number };
  onExplainGenerated?: () => void;
}

function scoreColor(score: number) {
  if (score >= 80) return "text-emerald-600 border-emerald-200 bg-emerald-50/50";
  if (score >= 60) return "text-amber-600 border-amber-200 bg-amber-50/50";
  return "text-rose-600 border-rose-200 bg-rose-50/50";
}

export function VisibilityAuditAiExplain({
  auditId,
  auditScore,
  auditStatus,
  quota,
  onExplainGenerated,
}: VisibilityAuditAiExplainProps) {
  const [explanation, setExplanation] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  const quotaPct = quota?.total ? (quota.used / quota.total) * 100 : 0;
  const isQuotaExceeded = quota?.total ? quota.used >= quota.total : false;

  async function generateExplanation() {
    if (loading || isQuotaExceeded) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/visibility-audits/${auditId}/explain`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status === 403) {
          setQuotaExceeded(true);
          setError(body.error ?? "Monthly AI explanation quota reached.");
        } else {
          throw new Error(body.error ?? "Failed to generate explanation");
        }
        return;
      }

      const data = (await res.json()) as { explanation?: string; tokensUsed?: number };
      setExplanation(data.explanation ?? null);
      onExplainGenerated?.();
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }

  if (auditStatus !== "completed") {
    return (
      <Card className={cn("overflow-hidden")}>
        <CardHeader>
          <CardTitle className="text-base text-foreground">AI Explanation</CardTitle>
          <CardDescription className="mt-1 text-sm text-muted-foreground">
            Run and complete the audit first to generate an AI explanation.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 text-center">
          <p className="text-sm text-muted-foreground">
            Audit status: {auditStatus}
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={cn("overflow-hidden")}>
      <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0 pb-2">
        <div className="flex items-center gap-2">
          <div>
            <CardTitle className="text-base text-foreground">AI Explanation</CardTitle>
            <CardDescription className="text-xs">
              OpenAI explains your audit score and priorities
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {quota && (
          <div className="rounded-lg border border-border/50 bg-muted/50 px-3 py-2">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-xs text-muted-foreground">AI explanations</span>
              <span className="text-xs font-medium text-foreground">
                {quota.used}/{quota.total}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-border/50 overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-500",
                  isQuotaExceeded ? "bg-rose-500" : quotaPct > 70 ? "bg-amber-500" : "bg-indigo-500",
                )}
                style={{ width: `${Math.min(100, quotaPct)}%` }}
              />
            </div>
            {isQuotaExceeded && (
              <p className="text-xs text-rose-600 mt-1">
                Monthly AI quota reached — upgrade to explain more audits
              </p>
            )}
          </div>
        )}

        {explanation && (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              AI Analysis
            </p>
            <div className="rounded-lg border border-border bg-card p-4 text-sm leading-relaxed whitespace-pre-wrap">
              {explanation}
            </div>
          </div>
        )}

        {error && !explanation && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3">
            <p className="text-xs text-rose-600">{error}</p>
          </div>
        )}

        <div className="flex items-center justify-between">
          <Button
            onClick={generateExplanation}
            disabled={loading || isQuotaExceeded || !!explanation}
            size="sm"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin mr-2" /> Generating…
              </>
            ) : isQuotaExceeded ? (
              "Quota Reached"
            ) : explanation ? (
              "Generated"
            ) : (
              "Explain with AI"
            )}
          </Button>
          {auditScore > 0 && (
            <span className={`text-xs font-medium ${scoreColor(auditScore)}`}>
              Score: {auditScore}/100
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}