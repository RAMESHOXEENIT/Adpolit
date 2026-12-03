import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getPlanPricing } from "@/lib/billing/plans";

export const dynamic = "force-dynamic";

const FEATURES = [
  {
    title: "KPI engine",
    description:
      "CTR, CPC, CPL, CPA, CVR and ROAS are calculated by the application — never by the AI. The model only reads the numbers.",
    tag: "Modules 12–14",
  },
  {
    title: "Change & anomaly detection",
    description:
      "Budget, status, bid and targeting changes are tracked. Unusual CPL, lead or spend movements are flagged with severity.",
    tag: "Modules 15–17",
  },
  {
    title: "Evidence-based explanations",
    description:
      "Observation → evidence → causes → context → confidence → recommendation. No invented causes, ever.",
    tag: "Modules 20–24",
  },
  {
    title: "Business context",
    description:
      "Closures, vacations, promotions and seasonal patterns are checked before the AI suggests an advertising problem.",
    tag: "Modules 18–19",
  },
  {
    title: "Recommendation center",
    description:
      "Review the evidence, then accept, reject, dismiss or mark complete. Nothing is ever executed automatically.",
    tag: "Modules 25–26",
  },
  {
    title: "Secure by design",
    description:
      "OAuth tokens encrypted at rest (AES-256-GCM), Row Level Security on every table, complete audit logging.",
    tag: "Modules 07, 37",
  },
];

const STEPS = [
  {
    n: "1",
    title: "Connect Google Ads",
    text: "Sign up, create a workspace, and authorize the account with secure Google OAuth.",
  },
  {
    n: "2",
    title: "Select account & sync",
    text: "Choose your ad account and import campaigns, creatives, audiences, and recent performance data.",
  },
  {
    n: "3",
    title: "See your KPIs",
    text: "Inspect dashboard and analytics views across 7/14/30/90-day windows and campaign segments.",
  },
  {
    n: "4",
    title: "Detect what changed",
    text: "Track budget shifts, spend anomalies, targeting adjustments, and campaign-level variations automatically.",
  },
  {
    n: "5",
    title: "Ask the AI",
    text: "Ask why performance moved. The system assembles evidence from the account, context, and historical patterns.",
  },
  {
    n: "6",
    title: "You decide",
    text: "Review the explanation, confidence, and recommendation; then make the final advertising decision yourself.",
  },
];

const PIPELINE = [
  "Ad platform",
  "API",
  "Normalization",
  "KPI engine",
  "Analytics",
  "AI context",
  "AI reasoning",
  "Recommendation",
  "Human",
];

const RULES = [
  "The AI never changes budgets, campaigns, bids or ads.",
  "Every conclusion must cite measured evidence — insufficient evidence lowers confidence to Low.",
  "Observed account history is always labeled differently from industry assumptions.",
  "The AI gets whitelisted, read-only, organization-scoped tools — never raw database access.",
];

const PHASES = [
  { n: 1, name: "Foundation" },
  { n: 2, name: "Business Setup" },
  { n: 3, name: "Google Ads" },
  { n: 4, name: "Ad Data" },
  { n: 5, name: "KPI & Analytics" },
  { n: 6, name: "Change Detection" },
  { n: 7, name: "Business Context" },
  { n: 8, name: "AI Intelligence" },
  { n: 9, name: "AI UX" },
  { n: 10, name: "Recommendations" },
  { n: 11, name: "Meta Ads" },
  { n: 12, name: "Reports" },
  { n: 13, name: "Users & Billing" },
  { n: 14, name: "Security" },
  { n: 15, name: "MCP" },
  { n: 16, name: "Agencies" },
  { n: 17, name: "Ad Actions" },
];

export default async function LandingPage() {
  const plans = await getPlanPricing();
  return (
    <>
      <section className="relative isolate overflow-hidden">
        <div className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute left-[-12%] top-[-10%] h-80 w-80 rounded-full bg-sky-500/20 blur-3xl" />
          <div className="absolute right-[-8%] top-[10%] h-96 w-96 rounded-full bg-cyan-500/15 blur-3xl" />
          <div className="absolute bottom-[-15%] left-[30%] h-72 w-72 rounded-full bg-emerald-500/15 blur-3xl" />
        </div>

        <div className="mx-auto max-w-7xl px-6 pb-20 pt-16 sm:pt-20 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-[1.12fr_0.88fr]">
            <div>
              <Badge variant="secondary" className="mb-6 border border-white/10 bg-white/60 text-sky-700 shadow-sm backdrop-blur-sm dark:bg-slate-900/60 dark:text-sky-200">
                Google Ads + Meta Ads · one performance workspace
              </Badge>

              <h1 className="max-w-xl text-4xl font-black tracking-[-0.06em] text-slate-950 sm:text-5xl lg:text-7xl dark:text-white">
                Know <span className="bg-gradient-to-r from-sky-600 via-indigo-600 to-cyan-500 bg-clip-text text-transparent">why</span> your ads changed.
              </h1>

              <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600 dark:text-slate-300">
                AdPilot AI connects to your accounts, calculates the KPIs that matter, detects changes
                and problems, and explains what happened with evidence in plain language.
              </p>

              <div className="mt-8 flex flex-wrap gap-3">
                <Button size="lg" asChild className="rounded-full">
                  <Link href="/register">Get started free</Link>
                </Button>
                <Button size="lg" variant="outline" asChild className="rounded-full border-slate-300 bg-white/60 text-slate-900 shadow-sm hover:bg-white dark:border-slate-700 dark:bg-slate-950/40 dark:text-slate-100">
                  <Link href="/#how-it-works">See how it works</Link>
                </Button>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-4 text-sm text-slate-600 dark:text-slate-300">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  Evidence-first decisions
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
                  Human remains in control
                </div>
              </div>
            </div>

            <div className="relative">
              <div className="absolute inset-0 -z-10 rounded-[2rem] bg-gradient-to-br from-sky-500/15 via-indigo-500/10 to-cyan-500/15 blur-2xl" />
              <div className="rounded-[28px] border border-slate-200 bg-white/75 p-4 shadow-[0_30px_80px_rgba(15,23,42,0.12)] backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/80">
                <div className="rounded-[22px] border border-slate-200 bg-slate-950 p-4 text-slate-100 dark:border-slate-800 dark:bg-slate-950">
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Performance</p>
                      <h2 className="mt-1 text-xl font-semibold">Conversion intel</h2>
                    </div>
                    <div className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-300">
                      +12.4%
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {[
                      { label: "Spend", value: "$4,820", change: "+10%" },
                      { label: "Leads", value: "142", change: "-18%" },
                      { label: "CPL", value: "$33.94", change: "+34%" },
                      { label: "CTR", value: "4.8%", change: "-3%" },
                    ].map((metric) => (
                      <div key={metric.label} className="rounded-2xl border border-slate-800 bg-slate-900 p-3">
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>{metric.label}</span>
                          <span className={metric.change.startsWith("+") ? "text-emerald-400" : "text-amber-400"}>{metric.change}</span>
                        </div>
                        <div className="mt-3 text-2xl font-bold text-white">{metric.value}</div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-5 rounded-2xl border border-slate-800 bg-slate-900 p-3">
                    <div className="mb-3 flex items-center justify-between text-xs text-slate-400">
                      <span>Signal quality</span>
                      <span>High confidence</span>
                    </div>
                    <div className="flex h-28 items-end gap-2">
                      {[26, 46, 34, 60, 52, 84, 72, 96].map((height, index) => (
                        <div key={height} className="flex-1 rounded-t-xl bg-gradient-to-t from-sky-500 via-indigo-500 to-cyan-400" style={{ height: `${height}%`, opacity: 0.45 + index * 0.07 }} />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="border-t border-slate-200/80 bg-white/50 dark:border-slate-800 dark:bg-slate-950/40">
        <div className="mx-auto max-w-6xl px-6 py-20 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-sky-700 dark:text-sky-300">Built for clarity</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-4xl">
              Everything you need to understand your ads
            </h2>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {FEATURES.map((feature) => (
              <Card key={feature.title} className="group h-full rounded-3xl border border-slate-200 bg-white/80 p-1 shadow-[0_20px_50px_rgba(15,23,42,0.04)] transition-transform duration-200 hover:-translate-y-1 dark:border-slate-800 dark:bg-slate-900/80">
                <div className="flex h-full flex-col rounded-[calc(1.5rem-1px)] bg-gradient-to-b from-white to-slate-50 p-5 dark:from-slate-900 dark:to-slate-950">
                  <div className="mb-5 flex items-start justify-between gap-3">
                    <CardTitle className="text-lg font-semibold text-slate-900 dark:text-white">{feature.title}</CardTitle>
                    <Badge variant="outline" className="shrink-0 rounded-full border-sky-200 bg-sky-50 text-[10px] font-medium uppercase tracking-[0.15em] text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
                      {feature.tag}
                    </Badge>
                  </div>
                  <CardDescription className="text-sm leading-6 text-slate-600 dark:text-slate-300">{feature.description}</CardDescription>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section id="how-it-works" className="border-t border-slate-200/80 dark:border-slate-800">
        <div className="mx-auto max-w-6xl px-6 py-20 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-cyan-700 dark:text-cyan-300">How it works</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-4xl">
              From account sync to evidence-backed answers
            </h2>
          </div>

          <ol className="mt-10 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {STEPS.map((step) => (
              <li key={step.n}>
                <Card className="h-full rounded-3xl border border-slate-200 bg-white/80 shadow-[0_18px_40px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900/80">
                  <CardHeader className="pb-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-sm font-bold text-white shadow-lg shadow-sky-500/30">
                        {step.n}
                      </span>
                      <CardTitle className="text-base font-semibold text-slate-900 dark:text-white">{step.title}</CardTitle>
                    </div>
                    <CardDescription className="mt-4 text-sm leading-6 text-slate-600 dark:text-slate-300">{step.text}</CardDescription>
                  </CardHeader>
                </Card>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="pricing" className="border-t border-slate-200/80 bg-white/50 dark:border-slate-800 dark:bg-slate-950/40">
        <div className="mx-auto max-w-6xl px-6 py-20 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-sky-700 dark:text-sky-300">Simple pricing</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-4xl">
              Start free. Upgrade when you grow.
            </h2>
            <p className="mt-4 text-slate-600 dark:text-slate-300">
              Create an account or log in before choosing a paid plan. Billing starts only after you confirm your package.
            </p>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {(["free", "pro", "agency"] as const).map((planId) => {
              const plan = plans[planId];
              return (
                <Card key={planId} className={planId === "pro" ? "border-sky-400 shadow-lg shadow-sky-500/10" : undefined}>
                  <CardHeader>
                    <CardTitle>{plan.name}</CardTitle>
                    <CardDescription>
                      <span className="text-3xl font-bold text-slate-950 dark:text-white">
                        {plan.monthlyPriceUsd === 0 ? "Free" : `$${plan.monthlyPriceUsd}`}
                      </span>
                      {plan.monthlyPriceUsd > 0 && <span> USD / month</span>}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
                      {plan.features.map((feature) => <li key={feature}>✓ {feature}</li>)}
                    </ul>
                    <Button
                      asChild
                      className="mt-6 w-full"
                      variant={planId === "pro" ? "default" : "outline"}
                    >
                      <Link
                        href={
                          planId === "free" ? "/register" : `/register?plan=${planId}`
                        }
                      >
                        {planId === "free" ? "Get started free" : `Choose ${plan.name}`}
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      <section id="principles" className="border-t border-slate-200/80 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-950/60">
        <div className="mx-auto max-w-6xl px-6 py-20 lg:px-8">
          <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-start">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-sky-700 dark:text-sky-300">Core principle</p>
              <blockquote className="mt-4 max-w-2xl text-2xl font-medium leading-relaxed text-slate-900 dark:text-white sm:text-3xl">
                “The AI should not guess why performance changed. It should identify what changed, collect evidence, check context, and only then explain the likely cause.”
              </blockquote>

              <div className="mt-8 flex flex-wrap items-center gap-2 text-sm">
                {PIPELINE.map((step, index) => (
                  <span key={step} className="flex items-center gap-2">
                    <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      {step}
                    </span>
                    {index < PIPELINE.length - 1 && <span className="text-slate-400">→</span>}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-[0_22px_50px_rgba(15,23,42,0.06)] dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Safety rules</h3>
              <ul className="mt-5 space-y-3">
                {RULES.map((rule) => (
                  <li key={rule} className="flex items-start gap-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">✓</span>
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section id="roadmap" className="border-t border-slate-200/80 dark:border-slate-800">
        <div className="mx-auto max-w-6xl px-6 py-20 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-600 dark:text-emerald-300">Roadmap</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-4xl">
              17 phases · 41 modules
            </h2>
          </div>

          <div className="mt-10 flex flex-wrap gap-2">
            {PHASES.map((phase) => (
              <span
                key={phase.n}
                className="rounded-full border border-slate-200 bg-white/70 px-3 py-1.5 text-sm text-slate-600 shadow-sm transition-colors hover:border-sky-200 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-300 hover:dark:border-sky-500/40"
                title={phase.name}
              >
                <span className="font-semibold text-slate-900 dark:text-white">Phase {phase.n}</span> · {phase.name}
              </span>
            ))}
          </div>

        </div>
      </section>

      <section className="border-t border-slate-200 bg-brand-gradient text-white dark:border-slate-800">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-8 px-6 py-16 sm:flex-row sm:items-center lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-sky-100">Ready to start</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Understand your ads before the next spend spike.</h2>
            <p className="mt-3 text-base text-sky-100/90">
              Create your workspace, connect Google Ads, and ask your first question — “Why did my CPL increase?”
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button size="lg" variant="secondary" asChild className="rounded-full">
              <Link href="/register">Get started free</Link>
            </Button>
            <Button
              size="lg"
              variant="outline"
              asChild
              className="rounded-full border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white"
            >
              <Link href="/login">Log in</Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
