import { requireOrg } from "@/lib/auth/guards";
import { ReportGenerator } from "@/components/report-generator";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";

/** Module 31 — Report Builder: weekly, monthly, campaign, lead-gen, executive, custom. */
export default async function ReportsPage() {
  const { supabase, organizationId } = await requireOrg();

  const { data, error } = await supabase
    .from("reports")
    .select("id, type, title, period_start, period_end, status, created_at")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(`Unable to load reports: ${error.message}`);

  const reports = data ?? [];

  return (
    <div className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Reports</h1>
          <p className="text-sm text-muted-foreground">
            Weekly AI reports, campaign reports, and custom exports.
          </p>
        </div>
        <ReportGenerator />
      </div>

      <div className="mt-6 grid gap-4">
        {reports.length === 0 && <p className="text-sm text-muted-foreground">No reports yet.</p>}
        {reports.map((r) => (
          <Card key={r.id}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">{r.title}</CardTitle>
                <Badge variant={r.status === "ready" ? "success" : "secondary"}>{r.status}</Badge>
              </div>
              <CardDescription>
                {r.type} · {r.period_start} → {r.period_end}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex gap-2">
              <a
                href={`/api/reports/${r.id}/export?format=csv`}
                className="rounded-md border px-3 py-1 text-sm hover:bg-accent"
              >
                Export CSV
              </a>
              <a
                href={`/api/reports/${r.id}/export?format=pdf`}
                className="rounded-md border px-3 py-1 text-sm hover:bg-accent"
              >
                Export PDF
              </a>
              <Link href="/chat" className="rounded-md border px-3 py-1 text-sm hover:bg-accent">
                Ask AI about this
              </Link>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
