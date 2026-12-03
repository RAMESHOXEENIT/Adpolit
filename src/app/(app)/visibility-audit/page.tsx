import { requireOrg } from "@/lib/auth/guards";
import { VisibilityAuditGenerator } from "@/components/visibility-audit-generator";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { VisibilityAuditDeleteButton } from "@/components/visibility-audit-delete-button";

/** Module 39 — Website Visibility Audit page. */
export default async function VisibilityAuditPage() {
  const { supabase, organizationId } = await requireOrg();

  const { data, error } = await supabase
    .from("visibility_audits")
    .select("*")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(`Unable to load audits: ${error.message}`);

  const audits = data ?? [];

  return (
    <div className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Visibility Audit</h1>
          <p className="text-sm text-muted-foreground">
            Scan any website for SEO, AI-readability, and performance issues.
            Get a visibility score and actionable recommendations.
          </p>
        </div>
        <VisibilityAuditGenerator />
      </div>

      <div className="mt-6 grid gap-4">
        {audits.length === 0 && (
          <p className="text-sm text-muted-foreground">No audits yet. Run your first scan above.</p>
        )}
        {audits.map((a) => (
          <Card key={a.id}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">{new URL(a.url).hostname}</CardTitle>
                <Badge variant={a.status === "completed" ? "success" : "secondary"}>
                  {a.status}
                </Badge>
              </div>
              <CardDescription>
                {a.url} · Score: {a.overall_score}/100
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-3">
              <Link
                href={`/visibility-audit/${a.id}`}
                className="rounded-md border px-3 py-1 text-sm hover:bg-accent"
              >
                View details
              </Link>
              <VisibilityAuditDeleteButton
                auditId={a.id}
                website={new URL(a.url).hostname}
              />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}