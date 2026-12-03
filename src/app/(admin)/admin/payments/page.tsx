import { listAllPayments } from "@/lib/admin/payments";
import { requireSuperadmin } from "@/lib/auth/guards";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import Link from "next/link";
import { CreditCard } from "lucide-react";

export default async function AdminPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  await requireSuperadmin();
  const [params] = await Promise.all([searchParams]);
  const page = Math.max(1, Number(params.page ?? 1) || 1);
  const payments = await listAllPayments({ page, q: params.q });
  const totalPages = Math.max(1, Math.ceil(payments.total / payments.perPage));

  const buildHref = (targetPage: number) => {
    const query = new URLSearchParams();
    query.set("page", String(targetPage));
    if (params.q) query.set("q", params.q);
    return `/admin/payments?${query.toString()}`;
  };

  return (
    <div className="space-y-7">
      <div className="relative overflow-hidden rounded-3xl border border-sky-200/70 bg-brand-gradient p-6 text-white shadow-xl shadow-sky-600/10 sm:p-8 dark:border-sky-500/30">
        <div className="relative flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white/90">
              <CreditCard className="h-3.5 w-3.5" />
              All platform payments
            </div>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Payments</h2>
            <p className="mt-2 text-sm leading-6 text-white/75">
              Every subscription payment across all workspaces — date, payer,
              amount, gateway, and provider reference.
            </p>
          </div>
          <div className="flex items-center gap-2 text-sm text-white/80">
            <CreditCard className="h-4 w-4" />
            Platform admin
          </div>
        </div>
      </div>

      <section className="space-y-4">
        <div>
          <h3 className="text-xl font-semibold tracking-tight">All user payments</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Payment transactions for every workspace, newest first.
          </p>
        </div>

        <form className="flex gap-2" action="/admin/payments" method="get">
          <input
            name="q"
            defaultValue={params.q ?? ""}
            placeholder="Search workspace, payer email, or provider ID…"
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
                    <TableHead>Workspace</TableHead>
                    <TableHead>Payer</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Gateway</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Provider reference</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Description</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments.rows.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground py-4">
                        {params.q ? "No payments match this search." : "No payments found."}
                      </TableCell>
                    </TableRow>
                  )}
                  {payments.rows.map((payment) => (
                    <TableRow key={payment.id}>
                      <TableCell>
                        <div className="font-medium">{payment.organizationName}</div>
                      </TableCell>
                      <TableCell className="text-sm">
                        {payment.userEmail ?? "Unknown user"}
                        <div className="text-xs text-muted-foreground">
                          {payment.userId}
                        </div>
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
                      <TableCell className="max-w-56">
                        <div className="truncate font-mono text-xs" title={payment.providerPaymentId ?? undefined}>
                          {payment.providerPaymentId ?? "—"}
                        </div>
                      </TableCell>
                      <TableCell>
                        {new Date(payment.createdAt).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-right text-sm">
                        <span className="truncate max-w-xs block" title={payment.description ?? undefined}>
                          {payment.description ?? "Subscription payment"}
                        </span>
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
            Page {payments.page} of {totalPages} · {payments.total} payments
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
    </div>
  );
}
