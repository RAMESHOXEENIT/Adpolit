import { CreditCard } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { UsageSnapshot } from "@/lib/usage/tracker";
import { cn } from "@/lib/utils";

/**
 * Module 36 — plan usage meter (shared by dashboard & billing).
 * Shows this month's consumption against the current plan's limits.
 */
export function UsageMeter({
  usage,
  className,
}: {
  usage: UsageSnapshot;
  className?: string;
}) {
  const rows: Array<{ key: string; label: string; value: number; limit: number }> = [
    { key: "ai", label: "AI tokens", value: usage.aiTokensThisMonth, limit: usage.limits.aiTokensPerMonth },
    { key: "connections", label: "Connected accounts", value: usage.connectedAccounts, limit: usage.limits.connectedAccounts },
    { key: "reports", label: "Reports", value: usage.reportsThisMonth, limit: usage.limits.reportsPerMonth },
    { key: "audits", label: "Visibility audits", value: usage.visibilityAuditsThisMonth, limit: usage.limits.visibilityAuditsPerMonth },
    { key: "audit-ai", label: "AI explanations", value: usage.visibilityAuditAiThisMonth, limit: usage.limits.visibilityAuditAiPerMonth },
  ];

  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardHeader>
        <div className="flex items-center gap-2">
          <span className="icon-chip h-10 w-10 bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-lg shadow-emerald-500/25">
            <CreditCard className="h-4.5 w-4.5" strokeWidth={2.2} />
          </span>
          <CardTitle className="text-base text-foreground">Plan usage</CardTitle>
        </div>
        <CardDescription className="mt-3">
          <span className="capitalize">{usage.plan}</span> plan limits for this month
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {rows.map((row) => {
          const pct = Math.min(100, Math.round((row.value / Math.max(1, row.limit)) * 100));
          return (
            <div key={row.key}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="font-medium text-foreground">{row.label}</span>
                <span className="tabular-nums text-muted-foreground">
                  {row.value.toLocaleString()} / {row.limit.toLocaleString()}
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className={cn(
                    "h-full rounded-full transition-all",
                    pct >= 90
                      ? "bg-amber-500"
                      : "bg-brand-gradient"
                  )}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
        <p className="text-xs text-muted-foreground">
          Data history: {usage.limits.dataHistoryDays} days
        </p>
      </CardContent>
    </Card>
  );
}
