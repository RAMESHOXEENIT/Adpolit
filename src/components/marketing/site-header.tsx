import Link from "next/link";
import { cache } from "react";

import { Button } from "@/components/ui/button";
import { getDashboardPath } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

const getSignedInDashboardPath = cache(async () => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return user ? getDashboardPath(user) : null;
  } catch {
    return null;
  }
});

const NAV = [
  { href: "/#features", label: "Features" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#pricing", label: "Pricing" },
  { href: "/#principles", label: "Principles" },
];

/**
 * Marketing site header (landing page).
 * Server component — shows "Dashboard" when signed in, Log in / Get started otherwise.
 */
export async function SiteHeader() {
  const dashboardPath = await getSignedInDashboardPath();

  return (
    <header className="sticky top-0 z-50 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-6">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-gradient text-sm text-white shadow-md shadow-primary/25">
            A
          </span>
          AdPilot <span className="text-gradient-brand">AI</span>
        </Link>

        <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} className="transition-colors hover:text-foreground">
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          {dashboardPath ? (
            <>
              <Button asChild variant="ghost">
                <Link href={dashboardPath}>Dashboard</Link>
              </Button>
              <Button asChild>
                <Link href="/chat">Ask the AI</Link>
              </Button>
            </>
          ) : (
            <>
              <Button asChild variant="ghost">
                <Link href="/login">Log in</Link>
              </Button>
              <Button asChild>
                <Link href="/register">Get started</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
