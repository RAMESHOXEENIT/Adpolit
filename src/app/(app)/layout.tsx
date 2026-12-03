import dynamic from "next/dynamic";
import { redirect } from "next/navigation";
import { Sparkles } from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";

const OrgSwitcher = dynamic(() => import("@/components/org-switcher").then((mod) => mod.OrgSwitcher));
const AppNav = dynamic(() => import("@/components/app-nav").then((mod) => mod.AppNav));
const SignOutButton = dynamic(() => import("@/components/sign-out-button").then((mod) => mod.SignOutButton));

/**
 * Authenticated app shell: sidebar navigation + org switcher (Module 04)
 * + role-gated links (Module 33).
 *
 * Non-throwing variant of requireOrg: users without a workspace are sent
 * to /onboarding by the redirect() below (which must NOT be caught).
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    // Belt and suspenders — middleware normally handles this.
    redirect("/login");
  }

  const { data: memberships, error: membershipsError } = await supabase
    .from("organization_users")
    .select("organization_id, role, organizations(name)")
    .eq("user_id", user.id);
  if (membershipsError) {
    throw new Error(`Unable to load workspace memberships: ${membershipsError.message}`);
  }

  const active = memberships?.[0] ?? null;

  if (!active) {
    redirect("/onboarding");
  }

  const orgName =
    (active.organizations as unknown as { name: string } | null)?.name ?? "Organization";

  return (
    <div className="min-h-screen md:flex">
        <aside className="z-20 flex w-full shrink-0 flex-col border-b border-border/70 bg-card/80 px-3 py-3 backdrop-blur-xl sm:px-4 sm:py-4 md:sticky md:top-0 md:h-screen md:w-64 md:overflow-y-auto md:border-b-0 md:border-r md:py-6">
          <div className="flex items-center gap-3 px-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-gradient text-white shadow-lg shadow-primary/25">
              <Sparkles className="h-4 w-4" />
            </span>
            <span className="text-lg font-bold tracking-tight">
              AdPilot <span className="text-gradient-brand">AI</span>
            </span>
          </div>

          <div className="mt-4 rounded-2xl border border-border/70 bg-gradient-to-br from-primary/5 via-card to-cyan-500/5 p-1.5 md:mt-6 md:p-2">
            <OrgSwitcher
              activeName={orgName}
              organizations={(memberships ?? []).map((m) => ({
                id: m.organization_id,
                name: (m.organizations as unknown as { name: string } | null)?.name ?? "Organization",
              }))}
            />
            <Badge variant="info" className="ml-1 mt-2">
              {active.role}
            </Badge>
          </div>

          <p className="mb-2 mt-7 hidden px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground md:block">
            Workspace
          </p>
          <AppNav organizationId={active.organization_id} />

          <div className="mt-4 border-t border-border/70 pt-3 md:mt-auto md:pt-4">
            <SignOutButton />
          </div>
        </aside>
        <main className="min-w-0 flex-1 overflow-x-hidden">{children}</main>
    </div>
  );
}
