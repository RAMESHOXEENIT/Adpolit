import Link from "next/link";

import { listAllUsers } from "@/lib/admin/service";
import { requireSuperadmin } from "@/lib/auth/guards";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";

/** Platform superadmin — all registered users with search + pagination. */
export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  const { page: pageRaw, q } = await searchParams;
  const page = Math.max(1, Number(pageRaw ?? 1) || 1);
  const { user } = await requireSuperadmin();
  const result = await listAllUsers({ page, search: q, excludeUserId: user.id });
  const totalPages = Math.max(1, Math.ceil(result.total / result.perPage));

  const buildHref = (p: number) => {
    const params = new URLSearchParams();
    params.set("page", String(p));
    if (q) params.set("q", q);
    return `/admin/users?${params.toString()}`;
  };

  return (
    <div className="admin-users-page space-y-5">
      <header className="admin-page-heading">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">People</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight">Users</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Find accounts and review their platform access.
          </p>
        </div>
        <Badge variant="outline" className="admin-count-badge">{result.total.toLocaleString()} total</Badge>
      </header>

      <form className="admin-search-form flex flex-wrap gap-2" action="/admin/users" method="get">
        <input
          name="q"
          defaultValue={q ?? ""}
          placeholder="Search by email…"
          aria-label="Search users by email"
          className="admin-search-input h-10 w-72 rounded-md border border-input bg-transparent px-3 text-sm shadow-sm"
        />
        <button type="submit" className="admin-search-button h-10 rounded-md border px-4 text-sm hover:bg-accent">
          Search
        </button>
      </form>

      <Card className="admin-table-card overflow-hidden">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Email</TableHead>
                  <TableHead>Signed up</TableHead>
                  <TableHead>Last sign-in</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.users.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground">
                      {q ? `No users matching “${q}” on this page.` : "No users found."}
                    </TableCell>
                  </TableRow>
                )}
                {result.users.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="font-medium">{u.email}</TableCell>
                    <TableCell>{new Date(u.created_at).toLocaleDateString()}</TableCell>
                    <TableCell>
                      {u.last_sign_in_at ? new Date(u.last_sign_in_at).toLocaleDateString() : "never"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={u.plan === "free" ? "secondary" : "success"} className="capitalize">
                        {u.plan}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        {u.banned && <Badge variant="destructive">banned</Badge>}
                        {!u.banned && !u.email_confirmed_at && (
                          <Badge variant="secondary">unverified</Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Link href={`/admin/users/${u.id}`} className="text-sm underline">
                        Inspect
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <div className="admin-pagination flex items-center justify-between text-sm text-muted-foreground">
        <span>
          Page {result.page} of {totalPages} · {result.total} users total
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
      <p className="text-xs text-muted-foreground">
        Note: email search filters the current page of Supabase Auth results.
      </p>
    </div>
  );
}
