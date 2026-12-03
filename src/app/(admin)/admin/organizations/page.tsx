import Link from "next/link";

import { listAllOrganizations } from "@/lib/admin/org";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** Platform superadmin — every organization on the platform. */
export default async function AdminOrganizationsPage() {
  const orgs = await listAllOrganizations();

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Owner</TableHead>
                <TableHead>Industry</TableHead>
                <TableHead>Members</TableHead>
                <TableHead>Connections</TableHead>
                <TableHead>Campaigns</TableHead>
                <TableHead>Created</TableHead>
                <TableHead /></TableRow>
            </TableHeader>
            <TableBody>
              {orgs.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground">
                    No organizations yet.
                  </TableCell>
                </TableRow>
              )}
              {orgs.map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="font-medium">
                    <Link href={`/admin/organizations/${o.id}`} className="underline">
                      {o.name}
                    </Link>
                  </TableCell>
                  <TableCell>{o.owner_email ?? "—"}</TableCell>
                  <TableCell>{o.industry ?? "—"}</TableCell>
                  <TableCell>{o.member_count}</TableCell>
                  <TableCell>{o.connection_count}</TableCell>
                  <TableCell>{o.campaign_count}</TableCell>
                  <TableCell>{new Date(o.created_at).toLocaleDateString()}</TableCell>
                  <TableCell>
                    <Link href={`/admin/organizations/${o.id}`} className="text-sm underline">
                      Inspect
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">Showing the 200 most recent organizations.</p>
    </div>
  );
}
