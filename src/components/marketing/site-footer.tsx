import Link from "next/link";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { href: "/#features", label: "Features" },
      { href: "/#how-it-works", label: "How it works" },
      { href: "/dashboard", label: "Dashboard" },
      { href: "/chat", label: "AI Chat" },
      { href: "/recommendations", label: "Recommendations" },
      { href: "/reports", label: "Reports" },
    ],
  },
  {
    title: "Get started",
    links: [
      { href: "/register", label: "Create account" },
      { href: "/login", label: "Log in" },
      { href: "/connections", label: "Connect Google Ads" },
      { href: "/settings/billing", label: "Billing" },
    ],
  },
  {
    title: "Resources",
    links: [
      { href: "/#principles", label: "Core principles" },
      { href: "/#roadmap", label: "Module roadmap" },
      { href: "/settings/ai", label: "AI preferences" },
      { href: "/settings/audit", label: "Audit logs" },
    ],
  },
];

const PRINCIPLES = [
  "The AI analyzes and recommends — never acts.",
  "Evidence before explanation.",
  "The application calculates every KPI.",
  "Observed history ≠ industry assumption.",
];

/** Marketing site footer (landing page). */
export function SiteFooter() {
  return (
    <footer className="border-t bg-card">
      <div className="mx-auto max-w-6xl px-6 py-12">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-2 text-lg font-bold">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-gradient text-sm text-white shadow-md shadow-primary/25">
                A
              </span>
              AdPilot <span className="text-gradient-brand">AI</span>
            </div>
            <p className="mt-3 max-w-xs text-sm text-muted-foreground">
              AI-powered advertising assistant for Google Ads and Meta Ads. It identifies what
              changed, collects evidence, and explains findings — you make the final decision.
            </p>
          </div>

          {COLUMNS.map((col) => (
            <div key={col.title}>
              <h3 className="text-sm font-semibold">{col.title}</h3>
              <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                {col.links.map((link) => (
                  <li key={link.label}>
                    <Link href={link.href} className="transition-colors hover:text-foreground">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-10 border-t pt-6">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Built on four principles
          </h3>
          <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
            {PRINCIPLES.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>

        <div className="mt-6 flex flex-col gap-1 border-t pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} AdPilot AI. All rights reserved.</p>
          <p>The AI analyzes and recommends — you stay in control of every advertising decision.</p>
        </div>
      </div>
    </footer>
  );
}
