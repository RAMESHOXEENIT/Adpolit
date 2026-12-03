"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";

/**
 * Module 13 — Dashboard filters: 7 / 14 / 30 / 90 days + custom.
 * Drives server-side KPI computation via the ?range= search param.
 *
 * Module 35 — `lockedRanges` are plan-gated (Free plan) and link to billing.
 */
const RANGES = [
  { key: "7d", label: "7 Days" },
  { key: "14d", label: "14 Days" },
  { key: "30d", label: "30 Days" },
  { key: "90d", label: "90 Days" },
];

export function PeriodFilter({
  ranges = RANGES,
  lockedRanges = [],
}: {
  ranges?: Array<{ key: string; label: string }>;
  lockedRanges?: Array<{ key: string; label: string }>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const active = searchParams.get("range") ?? "30d";

  function select(key: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("range", key);
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <div
      role="group"
      aria-label="Select reporting period"
      className="flex w-fit max-w-full flex-wrap gap-1 rounded-full border border-border/70 bg-card p-1 shadow-sm"
    >
      {ranges.map((r) => (
        <button
          key={r.key}
          onClick={() => select(r.key)}
          aria-pressed={active === r.key}
          className={`rounded-full px-3.5 py-1.5 text-sm transition-all ${
            active === r.key
              ? "bg-brand-gradient font-medium text-white shadow-md shadow-primary/25"
              : "text-muted-foreground hover:bg-accent hover:text-foreground"
          }`}
        >
          {r.label}
        </button>
      ))}
      {lockedRanges.map((r) => (
        <Link
          key={r.key}
          href="/settings/billing?plan=pro"
          title="Upgrade to Pro to unlock this range"
          className="flex items-center gap-1 rounded-full border border-dashed border-border px-3.5 py-1.5 text-sm text-muted-foreground transition-all hover:border-primary/50 hover:bg-accent hover:text-foreground"
        >
          <Lock className="h-3.5 w-3.5" />
          {r.label}
        </Link>
      ))}
    </div>
  );
}
