import { PlanPriceEditor } from "@/components/admin/plan-price-editor";
import { PaymentGatewaySettings } from "@/components/admin/payment-gateway-settings";
import { StripeConnectCard } from "@/components/admin/stripe-connect-card";
import { SubscriptionActions } from "@/components/admin/subscription-actions";
import { getPlanPricing } from "@/lib/billing/plans";
import { listSubscriptions } from "@/lib/admin/subscriptions";
import { requireSuperadmin } from "@/lib/auth/guards";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import Link from "next/link";
import { CreditCard, Sparkles } from "lucide-react";

export default async function AdminBillingPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  await requireSuperadmin();
  const [plans, params] = await Promise.all([getPlanPricing(), searchParams]);
  const page = Math.max(1, Number(params.page ?? 1) || 1);
  const subscriptions = await listSubscriptions({ page, q: params.q });
  const totalPages = Math.max(1, Math.ceil(subscriptions.total / subscriptions.perPage));

  const buildHref = (targetPage: number) => {
    const query = new URLSearchParams();
    query.set("page", String(targetPage));
    if (params.q) query.set("q", params.q);
    return `/admin/billing?${query.toString()}`;
  };

  return (
    <div className="space-y-7">
      <div className="relative overflow-hidden rounded-3xl border border-sky-200/70 bg-brand-gradient p-6 text-white shadow-xl shadow-sky-600/10 sm:p-8 dark:border-sky-500/30">
        <div className="pointer-events-none absolute -right-8 -top-16 h-56 w-56 rounded-full bg-white/10 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div className="max-w-xl">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white/90">
              <Sparkles className="h-3.5 w-3.5" />
              Revenue controls
            </div>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Plans & pricing</h2>
            <p className="mt-2 text-sm leading-6 text-white/75">
              Save subscription prices once. Public pricing and workspace billing stay in sync, independently of gateway setup.
            </p>
          </div>
          <div className="flex items-center gap-2 text-sm text-white/80">
            <CreditCard className="h-4 w-4" />
            USD Â· billed monthly
          </div>
        </div>
      </div>

      <section className="space-y-4">
        <div>
          <h3 className="text-xl font-semibold tracking-tight">User subscriptions</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Subscription status, billing gateway, provider reference, and renewal details for every workspace.
          </p>
        </div>

        <form className="flex gap-2" action="/admin/billing" method="get">
          <input
            name="q"
            defaultValue={params.q ?? ""}
            placeholder="Search workspace, email, or provider ID…"
            className="h-9 w-full max-w-md rounded-md border border-input bg-transparent px-3 text-sm shadow-sm"
          />
          <button type="submit" className="h-9 rounded-md border px-3 text-sm hover:bg-accent">
            Search
          </button>
        </form>

        <Card className="overflow-hidden">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User / workspace</TableHead>
                    <TableHead>Plan</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Gateway</TableHead>
                    <TableHead>Provider reference</TableHead>
                    <TableHead>Renewal</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {subscriptions.rows.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground">
                        {params.q ? "No subscriptions match this search." : "No subscriptions found."}
                      </TableCell>
                    </TableRow>
                  )}
                  {subscriptions.rows.map((subscription) => (
                    <TableRow key={subscription.id}>
                      <TableCell>
                        <div className="font-medium">
                          <Link href={`/admin/organizations/${subscription.organizationId}`} className="underline">
                            {subscription.organizationName}
                          </Link>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {subscription.ownerEmail ?? "Owner email unavailable"}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={subscription.plan === "free" ? "secondary" : "success"} className="capitalize">
                          {subscription.plan}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          <Badge
                            variant={
                              subscription.status === "active"
                                ? "success"
                                : subscription.status === "past_due"
                                  ? "warning"
                                  : subscription.status === "canceled"
                                    ? "destructive"
                                    : "secondary"
                            }
                            className="capitalize"
                          >
                            {subscription.status}
                          </Badge>
                          {subscription.paused && <Badge variant="warning">paused</Badge>}
                        </div>
                      </TableCell>
                      <TableCell className="capitalize">
                        {subscription.paymentGateway ?? "—"}
                        {subscription.currency && (
                          <span className="ml-1 text-xs uppercase text-muted-foreground">
                            / {subscription.currency}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="max-w-56">
                        <div className="truncate font-mono text-xs" title={subscription.providerSubscriptionId ?? undefined}>
                          {subscription.providerSubscriptionId ??
                            subscription.stripeSubscriptionId ??
                            subscription.stripeCustomerId ??
                            "—"}
                        </div>
                        {subscription.stripeCustomerId && subscription.paymentGateway === "stripe" && (
                          <div className="mt-1 truncate font-mono text-[10px] text-muted-foreground" title={subscription.stripeCustomerId}>
                            Customer: {subscription.stripeCustomerId}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        {subscription.currentPeriodEnd
                          ? new Date(subscription.currentPeriodEnd).toLocaleDateString()
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        {subscription.plan !== "free" && (
                          <SubscriptionActions
                            organizationId={subscription.organizationId}
                            status={subscription.status}
                            paused={subscription.paused}
                          />
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Page {subscriptions.page} of {totalPages} · {subscriptions.total} subscriptions
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link href={buildHref(page - 1)} className="rounded-md border px-3 py-1 hover:bg-accent">
                ← Previous
              </Link>
            )}
            {page < totalPages && (
              <Link href={buildHref(page + 1)} className="rounded-md border px-3 py-1 hover:bg-accent">
                Next →
              </Link>
            )}
          </div>
        </div>
      </section>
      <PlanPriceEditor
        prices={{ pro: plans.pro.monthlyPriceUsd, agency: plans.agency.monthlyPriceUsd }}
        limits={{
          free: plans.free.limits,
          pro: plans.pro.limits,
          agency: plans.agency.limits,
        }}
        storageAvailable={plans.storageAvailable}
      />
      <StripeConnectCard />
      <section className="space-y-4">
        <div>
          <h3 className="text-xl font-semibold tracking-tight">Payment gateways</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Configure provider credentials and choose which checkout methods customers can use.
          </p>
        </div>
        <PaymentGatewaySettings />
      </section>
    </div>
  );
}
