import Link from "next/link";
import { requireOrg } from "@/lib/auth/guards";
import { listOrganizationPayments } from "@/lib/billing/payments";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { CreditCard, Clock } from "lucide-react";

/** Settings → Payments — the workspace's own payment history. */
export default async function SettingsPaymentsPage() {
  const { organizationId, role } = await requireOrg();
  if (role !== "owner") {
    // billing:manage is owner-only (Module 33).
    return <div className="p-6">Access forbidden.</div>;
  }

  const payments = await listOrganizationPayments(organizationId);
  const totalPaid = payments
    .filter((p) => p.status === "paid")
    .reduce((sum, p) => sum + p.amount, 0);

  return (
    <div className="mx-auto grid max-w-6xl gap-7">
      <section className="relative overflow-hidden rounded-3xl border border-sky-200/70 bg-brand-gradient p-6 text-white shadow-xl shadow-sky-600/10 sm:p-8 dark:border-sky-500/30">
        <div className="relative flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white/90">
              <CreditCard className="h-3.5 w-3.5" />
              Payment history
            </div>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Your payments</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-white/75">
              One row per successful subscription payment. Refunds appear as separate rows.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start rounded-2xl border border-white/20 bg-white/10 px-4 py-3 sm:self-auto">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
              <CreditCard className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[11px] text-white/70">Total paid</p>
              <div className="flex items-baseline gap-1">
                <span className="text-2xl font-bold tracking-tight">
                  {totalPaid === 0 ? "$0" : `$${(totalPaid / 100).toFixed(2)}`}
                </span>
                <span className="ml-1 text-xs text-white/70">USD</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-end justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Payments</p>
            <h3 className="mt-1 text-xl font-bold tracking-tight">Payment history</h3>
          </div>
          <Link
            href="/settings/billing"
            className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium transition-colors hover:border-primary/40 hover:text-primary"
          >
            Manage plan <span aria-hidden="true">→</span>
          </Link>
        </div>
        <Card className="overflow-hidden">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Gateway</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Provider reference</TableHead>
                    <TableHead>Description</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground py-4">
                        <Clock className="mb-2 h-5 w-5 mx-auto text-muted-foreground" />
                        No payments yet. Your first successful checkout will appear here.
                      </TableCell>
                    </TableRow>
                  )}
                  {payments.map((payment) => (
                    <TableRow key={payment.id}>
                      <TableCell className="font-medium">
                        {new Date(payment.createdAt).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {new Intl.NumberFormat(undefined, {
                          style: "currency",
                          currency: payment.currency.toUpperCase(),
                        }).format(payment.amount / 100)}
                      </TableCell>
                      <TableCell className="capitalize">{payment.gateway}</TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            payment.status === "paid"
                              ? "success"
                              : payment.status === "refunded"
                                ? "secondary"
                                : "destructive"
                          }
                          className="capitalize"
                        >
                          {payment.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs truncate max-w-xs" title={payment.providerPaymentId ?? undefined}>
                        {payment.providerPaymentId ?? "—"}
                      </TableCell>
                      <TableCell className="text-sm">
                        {payment.description ?? "Subscription payment"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
