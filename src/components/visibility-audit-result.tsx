import { ArrowDown, ArrowUpRight, CalendarDays, MapPin } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { DoughnutChart } from "@/components/ui/doughnut-chart";

function scoreColor(score: number) {
  if (score >= 80) return "text-emerald-500";
  if (score >= 60) return "text-amber-500";
  return "text-rose-500";
}

function categorySectionId(category: string) {
  return `category-${category.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
}

function severityVariant(severity: string) {
  switch (severity) {
    case "critical":
      return "destructive";
    case "warning":
      return "warning";
    default:
      return "secondary";
  }
}

const CATEGORY_COLORS: Record<string, string> = {
  "Technical SEO": "text-blue-600",
  "Content SEO": "text-emerald-600",
  "AI Readability": "text-indigo-600",
  "Social & Schema": "text-cyan-600",
  "Performance & Mobile": "text-amber-600",
};

interface VisibilityAuditResultCardProps {
  audit: {
    id: string;
    url: string;
    overall_score: number;
    category_scores: Record<string, number>;
    findings: Array<{
      category: string;
      severity: string;
      title: string;
      description: string;
      fix: string;
      pageUrl?: string;
      location?: string;
      affectedItems?: string[];
      affectedItemCount?: number;
    }>;
    status: string;
    created_at: string;
  };
}

export function VisibilityAuditResultCard({ audit }: VisibilityAuditResultCardProps) {
  const findings = audit.findings ?? [];
  const categories = Object.entries(audit.category_scores ?? {});
  const categoryNames = Array.from(
    new Set([
      ...categories.map(([category]) => category),
      ...Object.keys(CATEGORY_COLORS),
      ...findings.map(({ category }) => category),
    ]),
  );
  const categoryDetails = categoryNames.map((category) => ({
    category,
    score: audit.category_scores?.[category],
    findings: findings.filter((finding) => finding.category === category),
  }));

  return (
    <Card className="overflow-hidden border-border/70 shadow-lg shadow-slate-950/5">
      <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 px-5 py-6 text-white sm:px-8 sm:py-8">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-300">
              Visibility audit
            </p>
            <a
              href={audit.url}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex max-w-full items-center gap-2 break-all text-sm text-slate-200 transition-colors hover:text-white"
            >
              {audit.url}
              <ArrowUpRight className="h-4 w-4 shrink-0" />
            </a>
          </div>
          <Badge
            variant={
              audit.status === "completed"
                ? "success"
                : audit.status === "failed"
                  ? "destructive"
                  : "secondary"
            }
            className="capitalize"
          >
            {audit.status}
          </Badge>
        </div>

        <div className="mt-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-slate-300">Overall visibility score</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className={`text-5xl font-bold tracking-tight ${scoreColor(audit.overall_score)}`}>
                {audit.overall_score}
              </span>
              <span className="text-sm text-slate-300">/ 100</span>
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-300">
            {findings.length} {findings.length === 1 ? "finding" : "findings"} to review
          </div>
        </div>
      </div>

      <CardContent className="space-y-8 p-5 sm:p-8">
        <section>
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-foreground">Category breakdown</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Scores across the five areas checked on this page.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {categories.map(([category, score]) => (
              <a
                key={category}
                href={`#${categorySectionId(category)}`}
                aria-label={`Jump to ${category} details`}
                className="relative flex min-h-36 items-center justify-center rounded-2xl border border-border/60 bg-gradient-to-b from-muted/40 to-card p-4 transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <ArrowDown
                  aria-hidden="true"
                  className="absolute right-3 top-3 h-3.5 w-3.5 text-muted-foreground"
                />
                <DoughnutChart
                  value={score}
                  label={category}
                  color={CATEGORY_COLORS[category] ?? "text-indigo-600"}
                  size={88}
                />
              </a>
            ))}
          </div>
        </section>

        <section>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div>
                <h2 className="text-sm font-semibold text-foreground">Category details</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                  Findings are grouped by category to show where each issue was found.
              </p>
            </div>
              <Badge variant="outline">
                {findings.length} {findings.length === 1 ? "finding" : "findings"}
              </Badge>
          </div>

            <div className="space-y-5">
              {categoryDetails.map(({ category, score, findings: categoryFindings }) => (
                <section
                  key={category}
                  id={categorySectionId(category)}
                  className="scroll-mt-6 overflow-hidden rounded-2xl border border-border/70"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-muted/30 px-4 py-3">
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">{category}</h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {typeof score === "number" ? (
                          <span className={scoreColor(score)}>{score}/100</span>
                        ) : (
                          "Score unavailable"
                        )}
                        {" · "}
                        {categoryFindings.length}{" "}
                        {categoryFindings.length === 1 ? "finding" : "findings"}
                      </p>
                    </div>
                    <Badge variant="outline">
                      {categoryFindings.length === 0
                        ? "No findings"
                        : `${categoryFindings.length} ${categoryFindings.length === 1 ? "issue" : "issues"}`}
                    </Badge>
                  </div>

                  {categoryFindings.length === 0 ? (
                    <p className="px-4 py-4 text-sm text-muted-foreground">
                      No findings were recorded for this category.
                    </p>
                  ) : (
                    <div className="space-y-3 p-3 sm:p-4">
                      {categoryFindings.map((finding, index) => {
                        const pageUrl = finding.pageUrl ?? audit.url;
                        return (
                          <article
                            key={`${finding.category}-${finding.title}-${index}`}
                            className="overflow-hidden rounded-xl border border-border/70 bg-card transition-shadow hover:shadow-md hover:shadow-slate-950/5"
                          >
                            <div className="p-4 sm:p-5">
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <h4 className="text-sm font-semibold text-foreground">
                                      {finding.title}
                                    </h4>
                                    <Badge
                                      variant={severityVariant(finding.severity)}
                                      className="capitalize"
                                    >
                                      {finding.severity}
                                    </Badge>
                                  </div>
                                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                                    {finding.description}
                                  </p>
                                </div>
                              </div>

                              <div className="mt-4 grid gap-3 rounded-xl bg-muted/40 p-3 text-xs sm:grid-cols-2">
                                <div className="min-w-0">
                                  <p className="mb-1 font-semibold uppercase tracking-wide text-muted-foreground">
                                    Scanned page
                                  </p>
                                  <a
                                    href={pageUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="break-all font-medium text-primary hover:underline"
                                  >
                                    {pageUrl}
                                  </a>
                                </div>
                                <div className="min-w-0">
                                  <p className="mb-1 flex items-center gap-1 font-semibold uppercase tracking-wide text-muted-foreground">
                                    <MapPin className="h-3.5 w-3.5" />
                                    Where to look
                                  </p>
                                  <p className="font-medium text-foreground">
                                    {finding.location ?? "Page-level check (location not recorded for this older audit)"}
                                  </p>
                                </div>
                              </div>

                              {!!finding.affectedItems?.length && (
                                <div className="mt-3 rounded-xl border border-border/60 px-3 py-3">
                                  <p className="mb-2 text-xs font-semibold text-foreground">
                                    Affected items
                                    {finding.affectedItemCount
                                      ? ` (${finding.affectedItemCount})`
                                      : ""}
                                  </p>
                                  <ul className="space-y-1.5">
                                    {finding.affectedItems.map((item) => (
                                      <li key={item} className="break-all text-xs text-muted-foreground">
                                        {item}
                                      </li>
                                    ))}
                                  </ul>
                                  {(finding.affectedItemCount ?? 0) > finding.affectedItems.length && (
                                    <p className="mt-2 text-xs text-muted-foreground">
                                      And {finding.affectedItemCount! - finding.affectedItems.length} more.
                                    </p>
                                  )}
                                </div>
                              )}

                              <div className="mt-4 rounded-xl border border-primary/15 bg-primary/[0.04] px-4 py-3">
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                                  Suggested fix
                                </p>
                                <p className="mt-1 text-sm leading-6 text-foreground">{finding.fix}</p>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              ))}
            </div>
        </section>
      </CardContent>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-muted/20 px-5 py-4 text-xs text-muted-foreground sm:px-8">
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays className="h-3.5 w-3.5" />
          Audited {new Date(audit.created_at).toLocaleDateString()}
        </span>
        <span>Audit ID: {audit.id.slice(0, 8)}</span>
      </footer>
    </Card>
  );
}
