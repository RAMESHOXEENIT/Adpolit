"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { VisibilityAuditAiExplain } from "@/components/visibility-audit-ai-explain";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Zap, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface VisibilityAuditDashboardProps {
  latestAudit?: {
    id: string;
    url: string;
    overall_score: number;
    category_scores: Record<string, number>;
    status: string;
    created_at: string;
  } | null;
  quota?: { used: number; total: number };
  aiQuota?: { used: number; total: number };
}

function scoreColor(score: number) {
  if (score >= 80) return "text-emerald-600 border-emerald-200 bg-emerald-50/50";
  if (score >= 60) return "text-amber-600 border-amber-200 bg-amber-50/50";
  return "text-rose-600 border-rose-200 bg-rose-50/50";
}

function isValidUrl(url: string): boolean {
  if (url.length < 4 || url.length > 2048) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function VisibilityAuditDashboard({
  latestAudit,
  quota,
  aiQuota,
}: VisibilityAuditDashboardProps) {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const quotaPct = quota?.total ? (quota.used / quota.total) * 100 : 0;
  const quotaExceeded = quota?.total ? quota.used >= quota.total : false;

  async function runAudit() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/visibility-audits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? "Failed to run audit");
      }
      router.refresh();
      setUrl("");
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className={cn("overflow-hidden")}>
      <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0 pb-2">
        <div className="flex items-center gap-2">
          <span className="icon-chip h-9 w-9 shrink-0 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-500 text-white shadow-lg shadow-cyan-500/25">
            <Zap className="h-4.5 w-4.5" strokeWidth={2.2} />
          </span>
          <div>
            <CardTitle className="text-base text-foreground">Visibility Audit</CardTitle>
            <CardDescription className="text-xs">
              Scan any website for AI visibility and SEO issues
            </CardDescription>
          </div>
        </div>
        <a
          href="/visibility-audit"
          className="rounded-md border px-3 py-1 text-xs hover:bg-accent transition-colors"
        >
          View all
        </a>
      </CardHeader>

      <CardContent className="space-y-3">
        {/* Quota banner when limits exist */}
        {quota && (
          <div className="rounded-lg border border-border/50 bg-muted/50 px-3 py-2">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-xs text-muted-foreground">Monthly audits</span>
              <span className="text-xs font-medium text-foreground">
                {quota.used}/{quota.total}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-border/50 overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-500",
                  quotaExceeded
                    ? "bg-rose-500"
                    : quotaPct > 70
                      ? "bg-amber-500"
                      : "bg-cyan-500",
                )}
                style={{ width: `${Math.min(100, quotaPct)}%` }}
              />
            </div>
            {quotaExceeded && (
              <p className="text-xs text-rose-600 mt-1">
                Monthly quota reached — upgrade to run more audits
              </p>
            )}
          </div>
        )}

        {latestAudit ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted-foreground truncate">
                  {new URL(latestAudit.url).hostname}
                </p>
                <div className="flex items-center gap-2">
                  <span className={`font-bold text-lg ${scoreColor(latestAudit.overall_score)}`}>
                    {latestAudit.overall_score}/100
                  </span>
                  <Badge
                    variant={
                      latestAudit.status === "completed"
                        ? "success"
                        : latestAudit.status === "failed"
                          ? "destructive"
                          : "secondary"
                    }
                    className="text-xs"
                  >
                    {latestAudit.status}
                  </Badge>
                </div>
              </div>
              <a
                href={`/visibility-audit/${latestAudit.id}`}
                className="rounded-md border px-3 py-1 text-xs hover:bg-accent transition-colors"
              >
                Details
              </a>
            </div>

            <div className="grid gap-1">
              {Object.entries(latestAudit.category_scores ?? {}).map(
                ([cat, score]) => (
                  <div
                    key={cat}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="text-xs text-muted-foreground">{cat}</span>
                    <div
                      className="w-24 h-1 rounded-full bg-muted/30 overflow-hidden"
                    >
                      <div
                        className={`h-full rounded-full transition-all ${scoreColor(
                          score as number
                        )}`}
                        style={{
                          width: `${Math.max(0, Math.min(100, score as number))}%`,
                        }}
                      />
                    </div>
                    <span className="text-xs font-medium w-4 text-right">
                      {score}
                    </span>
                  </div>
                )
              )}
            </div>
          </>
        ) : (
          <div className="rounded-2xl border border-dashed border-border bg-muted/40 px-4 py-8 text-center">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-cyan-500/15 text-cyan-600">
              <Zap className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-medium text-foreground">
              No audits yet
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Run your first AI visibility scan to see how discoverable your site is.
            </p>
          </div>
        )}

        <div className="flex items-center gap-2 pt-2 border-t border-border/50">
          <input
            type="url"
            placeholder="https://example.com"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="flex h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-sm w-full"
            aria-label="Website URL"
            disabled={busy || quotaExceeded}
          />
          <Button
            onClick={runAudit}
            disabled={busy || !url || !isValidUrl(url) || quotaExceeded}
            size="sm"
            className="shrink-0"
          >
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin mr-2" /> Scanning…
              </>
            ) : (
              "Audit"
            )}
          </Button>
          {error && <span className="text-xs text-destructive">{error}</span>}
        </div>

        {latestAudit && aiQuota && (
          <VisibilityAuditAiExplain
            auditId={latestAudit.id}
            auditScore={latestAudit.overall_score}
            auditStatus={latestAudit.status}
            quota={aiQuota}
          />
        )}
      </CardContent>
    </Card>
  );
}