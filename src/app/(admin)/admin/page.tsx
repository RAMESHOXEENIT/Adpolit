import Link from "next/link";

import { getPlatformOverview, getSubscriptionFinancialOverview } from "@/lib/admin/service";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireSuperadmin } from "@/lib/auth/guards";
import {
  Activity,
  BadgeCheck,
  Bot,
  Building2,
  MousePointerClick,
  ShieldCheck,
  Sparkles,
  UsersRound,
} from "lucide-react";

/** Platform admin overview, isolated from the organization dashboard. */
export default async function AdminOverviewPage() {
  const { user } = await requireSuperadmin();
  const [overview, finances] = await Promise.all([
    getPlatformOverview(user.id),
    getSubscriptionFinancialOverview(),
  ]);

  const stats = [
    { label: "Registered users", value: overview.totalUsers, icon: UsersRound, tone: "from-sky-500 to-indigo-500 shadow-sky-500/25" },
    { label: "Organizations", value: overview.totalOrganizations, icon: Building2, tone: "from-blue-500 to-indigo-500 shadow-blue-500/25" },
    { label: "Connected ad accounts", value: overview.connectedAccounts, icon: MousePointerClick, tone: "from-cyan-500 to-sky-500 shadow-cyan-500/25" },
    { label: "Campaigns", value: overview.totalCampaigns, icon: Activity, tone: "from-emerald-500 to-teal-500 shadow-emerald-500/25" },
    { label: "Open recommendations", value: overview.openRecommendations, icon: Sparkles, tone: "from-pink-500 to-cyan-500 shadow-pink-500/25" },
    { label: "AI messages", value: overview.aiMessages, icon: Bot, tone: "from-indigo-500 to-sky-500 shadow-indigo-500/25" },
    { label: "Audit events", value: overview.auditEvents, icon: ShieldCheck, tone: "from-slate-500 to-slate-700 shadow-slate-500/25" },
    { label: "Verified emails", value: overview.verifiedUsers, icon: BadgeCheck, tone: "from-teal-500 to-emerald-500 shadow-teal-500/25" },
  ];

  return (
    <div className="admin-dashboard space-y-10">
      <section>
        <div className="mb-4 flex items-end justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">At a glance</p>
            <h2 className="mt-1 text-lg font-semibold">Platform overview</h2>
          </div>
          <p className="hidden text-xs text-muted-foreground sm:block">Live platform totals</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {stats.map(({ label, value, icon: Icon, tone }) => (
            <Card key={label} className="admin-stat-card card-modern accent-line group relative overflow-hidden">
              <CardContent className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <CardDescription className="truncate text-xs font-medium">{label}</CardDescription>
                  <div className="mt-2 text-2xl font-bold tracking-tight">{value.toLocaleString()}</div>
                </div>
                <div
                  className={`admin-stat-icon icon-chip h-11 w-11 shrink-0 bg-gradient-to-br text-white shadow-lg transition-transform duration-200 group-hover:scale-105 ${tone}`}
                >
                  <Icon className="h-5 w-5" strokeWidth={2.2} />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-4">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Revenue</p>
          <h2 className="mt-1 text-lg font-semibold">Subscription finances</h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="admin-surface-card card-modern">
            <CardHeader className="pb-2">
              <CardDescription>Active subscriptions</CardDescription>
            </CardHeader>
            <CardContent><div className="text-2xl font-bold tracking-tight">{finances.activeSubscriptions}</div></CardContent>
          </Card>
          <Card className="admin-surface-card card-modern">
            <CardHeader className="pb-2">
              <CardDescription>Trialing subscriptions</CardDescription>
            </CardHeader>
            <CardContent><div className="text-2xl font-bold tracking-tight">{finances.trialingSubscriptions}</div></CardContent>
          </Card>
          <Card className="admin-surface-card card-modern">
            <CardHeader className="pb-2">
              <CardDescription>Past-due subscriptions</CardDescription>
            </CardHeader>
            <CardContent><div className="text-2xl font-bold tracking-tight">{finances.pastDueSubscriptions}</div></CardContent>
          </Card>
          <Card className="admin-revenue-feature overflow-hidden border-0 bg-brand-gradient text-white shadow-lg shadow-primary/20">
            <CardHeader className="pb-2">
              <CardDescription className="text-white/75">Monthly recurring revenue</CardDescription>
            </CardHeader>
            <CardContent>
              {finances.stripeConfigured ? (
                finances.monthlyRecurringRevenue.length > 0 ? (
                  <div className="space-y-1 text-2xl font-bold tracking-tight">
                    {finances.monthlyRecurringRevenue.map(({ currency, amount }) => (
                      <div key={currency}>
                        {new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amount)}
                        <span className="ml-1 text-xs font-normal text-white/75">{currency.toUpperCase()} / month</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-2xl font-bold tracking-tight">$0</div>
                )
              ) : (
                <div className="text-2xl font-bold tracking-tight">$0</div>
              )}
              {finances.unpricedSubscriptions > 0 && (
                <p className="mt-2 text-xs text-muted-foreground">
                  {finances.unpricedSubscriptions} subscription(s) have no fixed recurring price or were not found in Stripe.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-end justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">People</p>
            <h2 className="mt-1 text-lg font-semibold">Recently registered users</h2>
          </div>
          <Link href="/admin/users" className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium transition-colors hover:border-primary/40 hover:text-primary">
            View all <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="admin-table-surface overflow-x-auto rounded-2xl border border-border/70 bg-card shadow-[var(--shadow-card)]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Email</TableHead>
                <TableHead>Signed up</TableHead>
                <TableHead>Last sign-in</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Status</TableHead>
                <TableHead /></TableRow>
            </TableHeader>
            <TableBody>
              {overview.recentUsers.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    No users yet.
                  </TableCell>
                </TableRow>
              )}
              {overview.recentUsers.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="font-medium">{u.email}</TableCell>
                  <TableCell>{new Date(u.created_at).toLocaleDateString()}</TableCell>
                  <TableCell>{u.last_sign_in_at ? new Date(u.last_sign_in_at).toLocaleDateString() : "never"}</TableCell>
                  <TableCell>
                    <Badge variant={u.plan === "free" ? "secondary" : "success"} className="capitalize">
                      {u.plan}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      {u.banned && <Badge variant="destructive">banned</Badge>}
                      {!u.banned && u.email_confirmed_at && <Badge variant="success">verified</Badge>}
                      {!u.banned && !u.email_confirmed_at && <Badge variant="secondary">unverified</Badge>}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`/admin/users/${u.id}`}
                      className="inline-flex rounded-full border border-border px-2.5 py-1 text-xs font-medium transition-colors hover:border-primary/40 hover:text-primary"
                    >
                      Inspect
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  );
}
