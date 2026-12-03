import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CircleHelp,
  Crown,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";

import { requireOrg } from "@/lib/auth/guards";
import { compareKPIs, computeFromRows, type PerformanceTotals } from "@/lib/analytics/kpi";
import type { Anomaly } from "@/types/database";
import { getComparisonRange, getPresetRange, type PeriodPreset } from "@/lib/analytics/periods";
import { getRecentAnomalies } from "@/lib/intelligence/anomalies";
import { getRecentChanges } from "@/lib/intelligence/changes";
import { getDashboardAccess, getHistoryRangeOptions } from "@/lib/billing/plan-access";
import { getUsage } from "@/lib/usage/tracker";
import { listAgencyClients, type AgencyClient } from "@/lib/agency/service";
import { KpiCard } from "@/components/kpi-card";
import { PageHeader } from "@/components/page-header";
import { PeriodFilter } from "@/components/period-filter";
import { UsageMeter } from "@/components/usage-meter";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";
import { VisibilityAuditDashboard } from "@/components/visibility-audit-dashboard";

/**
 * Module 13 — Dashboard
 * KPIs: Spend, Leads, CPL, CTR, CPC, CVR, CPA
 * Charts: spend / leads / CPL trend (placeholder bars — replace with Recharts)
 * Filters: 7 / 14 / 30 / 90 days
 *
 * Module 14 — period comparison shown as deltas (vs previous equal period).
 *
 * Module 35/36 — plan-aware: the workspace plan (free/pro/agency) restricts
 * ranges, comparisons and signal counts, and unlocks Pro/Agency extras.
 */
export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const { supabase, organizationId } = await requireOrg();
  const { range } = await searchParams;

  const [{ data: audits }, usage] = await Promise.all([
    supabase
      .from("visibility_audits")
      .select("*")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(1),
    getUsage(organizationId),
  ]);
  const access = getDashboardAccess(usage.plan);

  // Plan-based monthly audit quotas.
  const quotaTotal = usage.limits.visibilityAuditsPerMonth;
  const quota = { used: usage.visibilityAuditsThisMonth, total: quotaTotal };

  // AI explanation quota from plan limits.
  const aiQuota = {
    used: usage.visibilityAuditAiThisMonth,
    total: usage.limits.visibilityAuditAiPerMonth,
  };

  const { ranges: dashboardRanges, lockedRanges } = getHistoryRangeOptions(
    access,
    usage.limits.dataHistoryDays,
  );
  const allowedPresets = dashboardRanges.map((item) => item.key);
  const defaultRange = allowedPresets.includes(access.defaultRange)
    ? access.defaultRange
    : dashboardRanges[dashboardRanges.length - 1]?.key ?? "7d";
  // Plan restriction: a range the plan does not include (Free → 90 days) falls back to the default.
  const preset = allowedPresets.includes(range as PeriodPreset) ? (range as PeriodPreset) : defaultRange as PeriodPreset;

  const current = getPresetRange(preset);
  const previous = getComparisonRange(preset) ?? getPresetRange("last_month");
  const selectedDays = Number(preset.slice(0, -1));
  const compareEnabled =
    access.compareEnabled && usage.limits.dataHistoryDays >= selectedDays * 2;

  const performanceStart = compareEnabled
    ? current.start < previous.start
      ? current.start
      : previous.start
    : current.start;
  const [{ data: performanceRows, error: performanceError }, anomalies, changes] = await Promise.all([
    supabase
      .from("performance_data")
      .select("date, campaign_id, provider, spend, impressions, clicks, leads, conversions, conversion_value, campaigns(name, currency)")
      .eq("organization_id", organizationId)
      .eq("entity_type", "campaign")
      .gte("date", performanceStart)
      .lte("date", current.end),
    getRecentAnomalies(organizationId, 14, 4),
    getRecentChanges(organizationId, 14, undefined, 4),
  ]);
  if (performanceError) {
    throw new Error(`Unable to load dashboard performance: ${performanceError.message}`);
  }

  const rows = performanceRows ?? [];
  const { current: cur, previous: prev } = {
    current: computeFromRows(rows.filter((row: { date: string }) => row.date >= current.start && row.date <= current.end)),
    previous: computeFromRows(rows.filter((row: { date: string }) => row.date >= previous.start && row.date <= previous.end)),
  };

  const comparison = compareKPIs(cur, prev);
  const change = (metric: string) => comparison.find((c) => c.metric === metric)?.change_pct ?? null;
  const dailyTotals = new Map<string, { spend: number; leads: number }>();
  for (const row of rows) {
    if (row.date < current.start) continue;
    const totals = dailyTotals.get(row.date) ?? { spend: 0, leads: 0 };
    totals.spend += Number(row.spend ?? 0);
    totals.leads += Number(row.leads ?? 0);
    dailyTotals.set(row.date, totals);
  }

  const dailyTrend: Array<{ date: string; spend: number; leads: number; cpl: number | null }> = [];
  const day = new Date(`${current.start}T00:00:00.000Z`);
  const lastDay = new Date(`${current.end}T00:00:00.000Z`);
  while (day <= lastDay) {
    const date = day.toISOString().slice(0, 10);
    const totals = dailyTotals.get(date) ?? { spend: 0, leads: 0 };
    dailyTrend.push({
      date,
      ...totals,
      cpl: totals.leads > 0 ? totals.spend / totals.leads : null,
    });
    day.setUTCDate(day.getUTCDate() + 1);
  }

  const maxSpend = Math.max(0, ...dailyTrend.map((point) => point.spend));
  const maxLeads = Math.max(0, ...dailyTrend.map((point) => point.leads));
  const maxCpl = Math.max(0, ...dailyTrend.map((point) => point.cpl ?? 0));
  const heightPercent = (value: number, max: number) => (max > 0 ? Math.max(2, (value / max) * 100) : 0);

  // Plan restriction — Free sees the 2 most recent signals, Pro/Agency see 4.
  const visibleAnomalies = anomalies.slice(0, access.maxSignals);
  const visibleChanges = changes.slice(0, Math.max(0, access.maxSignals - visibleAnomalies.length));

  // Pro & Agency extra — top campaigns by spend for the selected period.
  const topCampaigns = access.showTopCampaigns
    ? (() => {
        const groups = new Map<string, { name: string; provider: string; rows: Array<Partial<PerformanceTotals>> }>();
        for (const row of rows) {
          if (row.date < current.start || row.date > current.end || !row.campaign_id) continue;
          const key = String(row.campaign_id);
          const meta = row.campaigns as unknown as { name?: string } | null;
          const group = groups.get(key) ?? {
            name: meta?.name ?? "Campaign",
            provider: String(row.provider ?? ""),
            rows: [],
          };
          group.rows.push(row);
          groups.set(key, group);
        }
        return Array.from(groups.entries())
          .map(([id, group]) => ({
            id,
            name: group.name,
            provider: group.provider,
            kpis: computeFromRows(group.rows),
          }))
          .sort((a, b) => b.kpis.spend - a.kpis.spend)
          .slice(0, 5);
      })()
    : [];

  // Agency extra — client workspaces linked to this agency (Module 40).
  let agencyClients: AgencyClient[] = [];
  if (access.showAgencyPortfolio) {
    try {
      agencyClients = await listAgencyClients(organizationId);
    } catch (error) {
      console.warn("Dashboard: agency client workspaces are unavailable", error);
    }
  }

  return (
    <div className="min-h-screen p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          icon={Sparkles}
          eyebrow="Performance overview"
          title="Dashboard"
          description={
            <>
              {new Date(`${current.start}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}
              {" – "}
              {new Date(`${current.end}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}
              <span className="mx-2 text-border">/</span>
              {compareEnabled ? (
                <>
                  Compared with{" "}
                  {new Date(`${previous.start}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}
                  {" – "}
                  {new Date(`${previous.end}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}
                </>
              ) : access.compareEnabled ? (
                <span>Not enough plan history for this comparison</span>
              ) : (
                <span>Period comparison unlocks on Pro</span>
              )}
            </>
          }
          actions={
            <div className="flex flex-col items-start gap-3 sm:items-end">
              <Badge variant={access.plan === "free" ? "secondary" : "info"} className="capitalize">
                {access.planName} plan
              </Badge>
              <PeriodFilter ranges={dashboardRanges} lockedRanges={lockedRanges} />
            </div>
          }
        />

        {access.plan === "free" && (
          <section className="mt-6 flex flex-col gap-4 rounded-3xl border border-sky-200/60 bg-brand-gradient p-5 text-white shadow-xl shadow-sky-600/10 sm:flex-row sm:items-center sm:justify-between sm:p-6 dark:border-sky-500/30">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <Crown className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="font-semibold">You are on the Free plan</p>
                <p className="mt-1 text-sm leading-6 text-white/75">
                  90-day history, period comparisons, the full signal feed and campaign breakdowns unlock on Pro &amp; Agency.
                </p>
              </div>
            </div>
            <Button asChild className="shrink-0 rounded-full bg-white text-indigo-700 shadow-md hover:bg-white/90">
              <Link href="/settings/billing?plan=pro">Upgrade to Pro</Link>
            </Button>
          </section>
        )}

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard label="Spend" value={cur.spend} changePct={compareEnabled ? change("spend") : null} changeGoodWhen="neutral" format="currency" />
          <KpiCard label="Leads" value={cur.leads} changePct={compareEnabled ? change("leads") : null} />
          <KpiCard label="CPL" value={cur.cpl} changePct={compareEnabled ? change("cpl") : null} changeGoodWhen="decrease" format="currency" />
          <KpiCard label="CTR" value={cur.ctr} changePct={compareEnabled ? change("ctr") : null} format="percent" />
          <KpiCard label="CPC" value={cur.cpc} changePct={compareEnabled ? change("cpc") : null} changeGoodWhen="decrease" format="currency" />
          <KpiCard label="CVR" value={cur.cvr} changePct={compareEnabled ? change("cvr") : null} format="percent" />
          <KpiCard label="CPA" value={cur.cpa} changePct={compareEnabled ? change("cpa") : null} changeGoodWhen="decrease" format="currency" />
          <KpiCard label="Conversions" value={cur.conversions} changePct={compareEnabled ? change("conversions") : null} />
        </div>

        <VisibilityAuditDashboard latestAudit={audits?.[0] ?? null} quota={quota} aiQuota={aiQuota} />

        <div className="mt-6 grid gap-5 lg:grid-cols-3">
          <Card className="overflow-hidden lg:col-span-2">
            <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
              <div>
                <div className="flex items-center gap-2">
                  <span className="icon-chip h-10 w-10 bg-gradient-to-br from-sky-500 to-indigo-500 text-white shadow-lg shadow-sky-500/25">
                    <TrendingUp className="h-4.5 w-4.5" strokeWidth={2.2} />
                  </span>
                  <CardTitle className="text-base text-foreground">
                    Performance trends
                  </CardTitle>
                </div>
                <CardDescription className="mt-3">
                    Daily spend, leads, and cost per lead for the selected period
                </CardDescription>
              </div>
              <Badge variant="secondary" className="rounded-full">
                {preset.replace("d", " days")}
              </Badge>
            </CardHeader>
            <CardContent>
              <div
                role="img"
                aria-label={`Daily performance trends from ${current.start} to ${current.end}. Spend, leads, and cost per lead are scaled independently.`}
                className="overflow-x-auto rounded-2xl bg-muted/40 px-3 pb-2 pt-5"
              >
                <div className="min-w-[560px]">
                  <div className="flex h-44 items-end gap-1 sm:h-48 sm:gap-2">
                    {dailyTrend.map((point) => {
                      return (
                        <div
                          key={point.date}
                          className="group relative flex h-full min-w-0 flex-1 items-end justify-center gap-px"
                          title={`${point.date}: spend ${point.spend.toFixed(2)}, leads ${point.leads}, CPL ${point.cpl === null ? "n/a" : point.cpl.toFixed(2)}`}
                        >
                          <div
                            aria-label={`${point.date} spend`}
                            className="w-1/3 rounded-t-md bg-gradient-to-t from-indigo-600 to-sky-500 opacity-90 transition-opacity group-hover:opacity-100"
                            style={{ height: `${heightPercent(point.spend, maxSpend)}%` }}
                          />
                          <div
                            aria-label={`${point.date} leads`}
                            className="w-1/3 rounded-t-md bg-gradient-to-t from-cyan-500 to-sky-400 opacity-90 transition-opacity group-hover:opacity-100"
                            style={{ height: `${heightPercent(point.leads, maxLeads)}%` }}
                          />
                          <div
                            aria-label={`${point.date} CPL`}
                            className="w-1/3 rounded-t-md bg-gradient-to-t from-amber-500 to-orange-400 opacity-90 transition-opacity group-hover:opacity-100"
                            style={{ height: `${point.cpl === null ? 0 : heightPercent(point.cpl, maxCpl)}%` }}
                          />
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex justify-between pb-2 pt-1 text-[10px] text-muted-foreground" aria-hidden="true">
                    {dailyTrend
                      .filter((_, index) => index === 0 || index === dailyTrend.length - 1 || index % 7 === 0)
                      .map((point) => (
                        <span key={point.date}>
                          {new Date(`${point.date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}
                        </span>
                      ))}
                  </div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-gradient-to-r from-indigo-600 to-sky-500" />Spend</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-gradient-to-r from-cyan-500 to-sky-400" />Leads</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-gradient-to-r from-amber-500 to-orange-400" />CPL</span>
                {dailyTrend.every((point) => point.spend === 0 && point.leads === 0) && (
                  <span>No daily performance data is available for this period yet.</span>
                )}
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-4 text-xs text-muted-foreground">
                <span>{current.start}</span>
                <span className="flex items-center gap-1">
                  <BarChart3 className="h-3.5 w-3.5" />
                  Selected period
                </span>
                <span>{current.end}</span>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardHeader>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="icon-chip h-10 w-10 bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-lg shadow-amber-500/25">
                      <CircleHelp className="h-4.5 w-4.5" strokeWidth={2.2} />
                    </span>
                    <CardTitle className="text-base text-foreground">
                      Needs attention
                    </CardTitle>
                  </div>
                  <CardDescription className="mt-3">
                    Signals detected in the last 14 days
                  </CardDescription>
                </div>
                <Badge variant="outline" className="rounded-full">Recent signals</Badge>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {anomalies.length === 0 && changes.length === 0 && (
                  <div className="rounded-2xl border border-dashed border-border bg-muted/40 px-4 py-8 text-center">
                    <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                      <Sparkles className="h-5 w-5" />
                    </div>
                    <p className="mt-3 text-sm font-medium text-foreground">
                      All clear for now
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      No anomalies or campaign changes detected.
                    </p>
                  </div>
                )}
                {visibleAnomalies.map((anomaly: Anomaly) => {
                  const increased = anomaly.percentage_change >= 0;
                  return (
                    <div
                      key={anomaly.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-border/70 bg-muted/30 p-3 transition-colors hover:bg-muted/60"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                            increased
                              ? "bg-amber-500/15 text-amber-600 dark:text-amber-300"
                              : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                          }`}
                        >
                          {increased ? (
                            <ArrowUpRight className="h-4 w-4" />
                          ) : (
                            <ArrowDownRight className="h-4 w-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {anomaly.metric.toUpperCase()} movement
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {anomaly.percentage_change >= 0 ? "+" : ""}
                            {anomaly.percentage_change.toFixed(1)}% change
                          </p>
                        </div>
                      </div>
                      <Badge
                        variant={
                          anomaly.severity === "critical"
                            ? "destructive"
                            : anomaly.severity === "warning"
                              ? "warning"
                              : "secondary"
                        }
                        className="shrink-0 rounded-full"
                      >
                        {anomaly.severity}
                      </Badge>
                    </div>
                  );
                })}
                {visibleChanges.map((item: { id: string; campaigns?: { name?: string } | null; field: string; change_type: string }) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-border/70 bg-muted/30 p-3 transition-colors hover:bg-muted/60"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {(item as { campaigns?: { name?: string } }).campaigns?.name ?? "Campaign"}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {item.field} {item.change_type}
                      </p>
                    </div>
                    <Badge variant="outline" className="shrink-0 rounded-full">
                      change
                    </Badge>
                  </div>
                ))}
              </div>
              {access.plan === "free" && (
                <Link
                  href="/settings/billing?plan=pro"
                  className="mt-4 flex items-center justify-center gap-2 rounded-2xl border border-dashed border-primary/40 bg-primary/5 px-3 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary/10"
                >
                  <Crown className="h-4 w-4" />
                  Upgrade to Pro to see every signal
                </Link>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="mt-6 grid gap-5 lg:grid-cols-3">
          {access.showTopCampaigns && (
            <Card className="overflow-hidden lg:col-span-2">
              <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="icon-chip h-10 w-10 bg-gradient-to-br from-indigo-500 to-cyan-500 text-white shadow-lg shadow-indigo-500/25">
                      <BarChart3 className="h-4.5 w-4.5" strokeWidth={2.2} />
                    </span>
                    <CardTitle className="text-base text-foreground">Top campaigns</CardTitle>
                  </div>
                  <CardDescription className="mt-3">
                    Highest spend in the selected period — calculated by the KPI engine
                  </CardDescription>
                </div>
                <Badge variant="info" className="shrink-0 rounded-full">Pro</Badge>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Campaign</TableHead>
                      <TableHead className="hidden sm:table-cell">Platform</TableHead>
                      <TableHead className="text-right">Spend</TableHead>
                      <TableHead className="text-right">Leads</TableHead>
                      <TableHead className="text-right">CPL</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {topCampaigns.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-muted-foreground">
                          No campaign performance data for this period.
                        </TableCell>
                      </TableRow>
                    ) : (
                      topCampaigns.map((campaign) => (
                        <TableRow key={campaign.id}>
                          <TableCell className="max-w-[10rem] truncate font-medium sm:max-w-[16rem]">
                            {campaign.name}
                          </TableCell>
                          <TableCell className="hidden capitalize sm:table-cell">{campaign.provider}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatCurrency(campaign.kpis.spend)}</TableCell>
                          <TableCell className="text-right tabular-nums">{campaign.kpis.leads}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {campaign.kpis.cpl !== null ? formatCurrency(campaign.kpis.cpl) : "—"}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          <UsageMeter usage={usage} className={access.showTopCampaigns ? "" : "lg:col-span-3"} />
        </div>

        {access.showAgencyPortfolio && (
          <Card className="mt-6 overflow-hidden">
            <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
              <div>
                <div className="flex items-center gap-2">
                  <span className="icon-chip h-10 w-10 bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-lg shadow-emerald-500/25">
                    <Users className="h-4.5 w-4.5" strokeWidth={2.2} />
                  </span>
                  <CardTitle className="text-base text-foreground">Client workspaces</CardTitle>
                </div>
                <CardDescription className="mt-3">
                  Agency plan — organizations linked to this workspace
                </CardDescription>
              </div>
              <Badge variant="info" className="shrink-0 rounded-full">Agency</Badge>
            </CardHeader>
            <CardContent>
              {agencyClients.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-border bg-muted/40 px-4 py-6 text-center text-sm text-muted-foreground">
                  No client workspaces linked yet.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {agencyClients.slice(0, 9).map((client) => (
                    <div
                      key={client.client_organization_id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-border/70 bg-muted/30 p-3 transition-colors hover:bg-muted/60"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">{client.client_name}</p>
                        <p className="text-xs capitalize text-muted-foreground">{client.role}</p>
                      </div>
                      <Badge variant="outline" className="shrink-0 rounded-full">
                        {client.connected_accounts} {client.connected_accounts === 1 ? "account" : "accounts"}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild className="rounded-full">
            <Link href="/chat">
              <Sparkles className="h-4 w-4" />
              Ask the AI why
            </Link>
          </Button>
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/recommendations">View recommendations</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
