import { requireOrg } from "@/lib/auth/guards";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/page-header";
import { formatCurrency } from "@/lib/utils";
import { Megaphone } from "lucide-react";
import type { Campaign } from "@/types/database";

/** Module 10/13 — Campaigns list (normalized across Google and Meta). */
export default async function CampaignsPage() {
  const { supabase, organizationId } = await requireOrg();

  const { data, error } = await supabase
    .from("campaigns")
    .select("id, name, provider, status, budget, currency")
    .eq("organization_id", organizationId)
    .order("name");
  if (error) throw new Error(`Unable to load campaigns: ${error.message}`);

  const campaigns = (data as Campaign[]) ?? [];

  return (
    <div className="p-6">
      <PageHeader
        icon={Megaphone}
        eyebrow="Advertising"
        title="Campaigns"
        description="Normalized view of every connected advertising account."
      />

      <div className="mt-6 overflow-hidden rounded-2xl border border-border/70 bg-card shadow-[var(--shadow-card)]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Provider</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Budget</TableHead>
              <TableHead>Currency</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {campaigns.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground">
                  No campaigns yet. Connect an advertising account and run a sync.
                </TableCell>
              </TableRow>
            ) : (
              campaigns.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{c.provider}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={c.status === "enabled" ? "success" : "secondary"}>{c.status}</Badge>
                  </TableCell>
                  <TableCell>{c.budget !== null ? formatCurrency(c.budget, c.currency) : "—"}</TableCell>
                  <TableCell>{c.currency}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
