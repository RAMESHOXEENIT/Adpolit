import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  DollarSign,
  Eye,
  Minus,
  MousePointer2,
  MousePointerClick,
  Target,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";

/** Per-metric gradient icon chips — Ocean Aura cool spectrum + warm semantic accents. */
const METRIC_META: Record<string, { icon: LucideIcon; chip: string }> = {
  Spend: { icon: DollarSign, chip: "from-sky-500 to-indigo-500 shadow-sky-500/25" },
  Leads: { icon: Users, chip: "from-indigo-500 to-cyan-500 shadow-indigo-500/25" },
  CPL: { icon: Target, chip: "from-cyan-500 to-teal-500 shadow-cyan-500/25" },
  CTR: { icon: Eye, chip: "from-blue-500 to-sky-500 shadow-blue-500/25" },
  CPC: { icon: MousePointer2, chip: "from-teal-500 to-cyan-500 shadow-teal-500/25" },
  CVR: { icon: MousePointerClick, chip: "from-emerald-500 to-teal-500 shadow-emerald-500/25" },
  CPA: { icon: TrendingDown, chip: "from-amber-500 to-orange-500 shadow-amber-500/25" },
  Conversions: { icon: TrendingUp, chip: "from-rose-500 to-indigo-500 shadow-rose-500/25" },
};

const FALLBACK_META = { icon: BarChart3, chip: "from-sky-500 to-indigo-500 shadow-sky-500/25" };

/** Module 13 — KPI display card. Values come from the KPI engine, never the AI. */
export function KpiCard({
  label,
  value,
  changePct,
  changeGoodWhen = "increase",
  format = "number",
  hint,
}: {
  label: string;
  value: number | null;
  changePct?: number | null;
  changeGoodWhen?: "increase" | "decrease" | "neutral";
  format?: "currency" | "number" | "percent";
  hint?: string;
}) {
  const display =
    value === null
      ? "—"
      : format === "currency"
        ? formatCurrency(value)
        : format === "percent"
          ? `${value.toFixed(1)}%`
          : formatNumber(Math.round(value * 100) / 100);

  const up = (changePct ?? 0) > 0;
  const flat = changePct === 0;
  const favorable =
    changeGoodWhen === "neutral" || flat ? null : changeGoodWhen === "increase" ? up : !up;

  const { icon: Icon, chip } = METRIC_META[label] ?? FALLBACK_META;

  return (
    <Card className="card-modern accent-line group relative overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle className="text-[13px] font-medium text-muted-foreground">{label}</CardTitle>
        <span
          className={cn(
            "icon-chip h-10 w-10 bg-gradient-to-br text-white shadow-lg transition-transform duration-200 group-hover:scale-105",
            chip
          )}
        >
          <Icon className="h-4.5 w-4.5" strokeWidth={2.2} />
        </span>
      </CardHeader>
      <CardContent className="pb-5">
        <div className="text-[26px] font-bold tracking-tight text-foreground">{display}</div>
        {changePct !== null && changePct !== undefined && (
          <Badge
            variant="secondary"
            className={cn(
              "mt-3 border-0 px-2.5 py-1",
              favorable === null
                ? "bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300"
                : favorable
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                  : "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300"
            )}
          >
            {flat ? (
              <Minus className="h-3.5 w-3.5" />
            ) : up ? (
              <ArrowUpRight className="h-3.5 w-3.5" />
            ) : (
              <ArrowDownRight className="h-3.5 w-3.5" />
            )}
            {up ? "+" : ""}
            {changePct.toFixed(1)}%
            <span className="ml-1 font-normal opacity-70">vs prev.</span>
          </Badge>
        )}
        {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}
