import Link from "next/link";
import { ShieldCheck, Sparkles } from "lucide-react";

import { SignOutButton } from "@/components/sign-out-button";
import { AdminNav } from "@/components/admin/admin-nav";
import { requireSuperadmin } from "@/lib/auth/guards";

/** Isolated platform-admin shell; access does not depend on a user workspace. */
export default async function PlatformAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = await requireSuperadmin();

  return (
    <div className="admin-shell min-h-screen md:flex">
      <aside className="admin-sidebar flex w-full shrink-0 flex-col border-b border-border/70 bg-card/85 px-4 py-5 backdrop-blur-xl md:sticky md:top-0 md:h-screen md:w-64 md:overflow-y-auto md:border-b-0 md:border-r md:px-5 md:py-6">
        <Link href="/admin" className="flex items-center gap-3 px-2 text-lg font-bold tracking-tight">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-gradient text-white shadow-lg shadow-primary/25">
            <Sparkles className="h-4 w-4" />
          </span>
          <span>AdPilot <span className="text-gradient-brand">AI</span></span>
        </Link>
        <div className="mt-7 rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/10 via-card to-cyan-500/10 p-3">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-primary">
            <ShieldCheck className="h-3.5 w-3.5" />
            Platform administrator
          </div>
          <p className="mt-1.5 truncate text-sm font-medium text-foreground">{user.email}</p>
        </div>
        <AdminNav />
        <div className="mt-8 border-t border-border/70 pt-4 md:mt-auto">
          <SignOutButton />
        </div>
      </aside>
      <main className="admin-main min-w-0 flex-1 overflow-x-hidden">
        <div className="admin-topbar border-b border-border/70 bg-card/45 px-5 py-5 backdrop-blur sm:px-8">
          <div className="mx-auto flex max-w-7xl items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                Control center
              </p>
              <h1 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">Platform admin</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Cross-organization users, workspaces and platform health.
              </p>
            </div>
            <div className="hidden items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-600 sm:flex dark:text-emerald-300">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
              Platform online
            </div>
          </div>
        </div>
        <div className="admin-content mx-auto max-w-7xl p-5 sm:p-8">{children}</div>
      </main>
    </div>
  );
}
