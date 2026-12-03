import { requireOrg } from "@/lib/auth/guards";
import { getDashboardAccess, getHistoryRangeOptions } from "@/lib/billing/plan-access";
import { getUsage } from "@/lib/usage/tracker";
import { computeFromRows } from "@/lib/analytics/kpi";
import { getPresetRange, type PeriodPreset } from "@/lib/analytics/periods";
import { KpiCard } from "@/components/kpi-card";
import { PeriodFilter } from "@/components/period-filter";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { formatCurrency } from "@/lib/utils";
import type { Provider } from "@/types/database";

const PROVIDERS: Array<{ id: Provider | "all"; label: string }> = [
  { id: "all", label: "All platforms" },
  { id: "google", label: "Google Ads" },
  { id: "meta", label: "Meta Ads" },
  { id: "microsoft", label: "Microsoft Ads" },
];

/** Module 13/14 — Analytics: per-campaign KPI breakdown + period comparison. */
export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; provider?: string }>;
}) {
  const { supabase, organizationId } = await requireOrg();
  const { range, provider: providerParam } = await searchParams;
  const usage = await getUsage(organizationId);
  const access = getDashboardAccess(usage.plan);
  const { ranges, lockedRanges } = getHistoryRangeOptions(access, usage.limits.dataHistoryDays);
  const allowedRanges = ranges.map((item) => item.key);
  const defaultRange = allowedRanges.includes(access.defaultRange)
    ? access.defaultRange
    : ranges[ranges.length - 1]?.key ?? "7d";
  const preset: PeriodPreset = ranges.find((item) => item.key === range)?.key ?? defaultRange;
  const selectedProvider = PROVIDERS.some((option) => option.id === providerParam)
    ? providerParam as Provider | "all"
    : "all";
  const period = getPresetRange(preset);

  let performanceQuery = supabase
    .from("performance_data")
    .select("campaign_id, provider, spend, impressions, clicks, leads, conversions, conversion_value, campaigns(name, currency)")
    .eq("organization_id", organizationId)
    .gte("date", period.start)
    .lte("date", period.end);
  if (selectedProvider !== "all") performanceQuery = performanceQuery.eq("provider", selectedProvider);

  const [{ data: perf, error: performanceError }, { data: campaigns, error: campaignsError }] = await Promise.all([
    performanceQuery,
    supabase.from("campaigns").select("id, name, currency, status").eq("organization_id", organizationId),
  ]);
  if (performanceError) throw new Error(`Unable to load analytics performance: ${performanceError.message}`);
  if (campaignsError) throw new Error(`Unable to load analytics campaigns: ${campaignsError.message}`);

  const totals = computeFromRows(perf ?? []);

  const byCampaign = new Map<string, { rows: Record<string, unknown>[]; name: string; currency: string; provider: string }>();
  for (const row of perf ?? []) {
    const id = String(row.campaign_id);
    const meta = row.campaigns as unknown as { name?: string; currency?: string } | null;
    if (!byCampaign.has(id)) {
      byCampaign.set(id, {
        rows: [],
        name: meta?.name ?? "Unknown",
        currency: meta?.currency ?? "USD",
        provider: String(row.provider),
      });
    }
    byCampaign.get(id)!.rows.push(row as unknown as Record<string, unknown>);
  }

  return (
    <div className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Analytics</h1>
          <p className="text-sm text-muted-foreground">
            {period.start} → {period.end}
          </p>
        </div>
        <PeriodFilter ranges={ranges} lockedRanges={lockedRanges} />
      </div>

      <div className="mt-4 flex flex-wrap gap-2" aria-label="Filter by advertising platform">
        {PROVIDERS.map((option) => (
          <a
            key={option.id}
            href={`/analytics?range=${preset}&provider=${option.id}`}
            aria-current={selectedProvider === option.id ? "page" : undefined}
            className={`rounded-full border px-3 py-1.5 text-sm ${
              selectedProvider === option.id
                ? "border-primary bg-primary text-primary-foreground"
                : "hover:bg-accent"
            }`}
          >
            {option.label}
          </a>
        ))}
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <KpiCard label="Spend" value={totals.spend} format="currency" />
        <KpiCard label="Clicks" value={totals.clicks} />
        <KpiCard label="CTR" value={totals.ctr} format="percent" />
        <KpiCard label="CPC" value={totals.cpc} format="currency" />
        <KpiCard label="CPL" value={totals.cpl} format="currency" />
        <KpiCard label="ROAS" value={totals.roas} />
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Campaign performance</CardTitle>
          <CardDescription>KPIs calculated by the application KPI engine</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Campaign</TableHead>
                <TableHead>Platform</TableHead>
                <TableHead>Spend</TableHead>
                <TableHead>Clicks</TableHead>
                <TableHead>Leads</TableHead>
                <TableHead>CPC</TableHead>
                <TableHead>CPL</TableHead>
                <TableHead>CVR</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {byCampaign.size === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground">
                    No performance data for this period.
                  </TableCell>
                </TableRow>
              ) : (
                Array.from(byCampaign.entries()).map(([id, group]) => {
                  const k = computeFromRows(group.rows);
                  return (
                    <TableRow key={id}>
                      <TableCell className="font-medium">{group.name}</TableCell>
                      <TableCell className="capitalize">{group.provider}</TableCell>
                      <TableCell>{formatCurrency(k.spend, group.currency)}</TableCell>
                      <TableCell>{k.clicks}</TableCell>
                      <TableCell>{k.leads}</TableCell>
                      <TableCell>{k.cpc !== null ? formatCurrency(k.cpc) : "—"}</TableCell>
                      <TableCell>{k.cpl !== null ? formatCurrency(k.cpl) : "—"}</TableCell>
                      <TableCell>{k.cvr !== null ? `${k.cvr.toFixed(1)}%` : "—"}</TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
          {(campaigns ?? []).length === 0 && (
            <p className="mt-3 text-xs text-muted-foreground">No campaigns connected yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
