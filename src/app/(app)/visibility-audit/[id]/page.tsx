import { requireOrg } from "@/lib/auth/guards";
import { VisibilityAuditResultCard } from "@/components/visibility-audit-result";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import Link from "next/link";
import { VisibilityAuditDeleteButton } from "@/components/visibility-audit-delete-button";
import { VisibilityAuditExportButton } from "@/components/visibility-audit-export-button";

/** Module 39 — Individual visibility audit detail page. */
export default async function VisibilityAuditDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, organizationId } = await requireOrg();

  const { data, error } = await supabase
    .from("visibility_audits")
    .select("*")
    .eq("id", id)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (error) throw new Error(`Unable to load audit: ${error.message}`);
  if (!data) {
    throw new Error("Audit not found");
  }

  return (
    <div className="p-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Visibility Audit</h1>
          <p className="text-sm text-muted-foreground">{data.url}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/visibility-audit" className="rounded-md border px-3 py-1 text-sm hover:bg-accent">
            Back to all audits
          </Link>
          <VisibilityAuditDeleteButton
            auditId={data.id}
            website={new URL(data.url).hostname}
            redirectToList
          />
          <VisibilityAuditExportButton audit={data} />
        </div>
      </div>

      <VisibilityAuditResultCard audit={data} />
    </div>
  );
}