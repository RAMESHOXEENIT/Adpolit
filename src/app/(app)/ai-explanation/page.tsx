import Link from "next/link";

import { VisibilityAuditAiExplain } from "@/components/visibility-audit-ai-explain";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireOrg } from "@/lib/auth/guards";
import { getUsage } from "@/lib/usage/tracker";

export default async function AiExplanationPage() {
  const { supabase, organizationId } = await requireOrg();
  const [{ data: audit, error }, usage] = await Promise.all([
    supabase
      .from("visibility_audits")
      .select("id, overall_score, status")
      .eq("organization_id", organizationId)
      .eq("status", "completed")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    getUsage(organizationId),
  ]);

  if (error) throw new Error(`Unable to load the latest completed audit: ${error.message}`);

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold">AI Explanation</h1>
        <p className="text-sm text-muted-foreground">
          Get an AI-generated explanation of your latest completed visibility audit.
        </p>
      </div>

      {audit ? (
        <VisibilityAuditAiExplain
          auditId={audit.id}
          auditScore={audit.overall_score}
          auditStatus={audit.status}
          quota={{
            used: usage.visibilityAuditAiThisMonth,
            total: usage.limits.visibilityAuditAiPerMonth,
          }}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>No completed audit yet</CardTitle>
            <CardDescription>
              Complete a visibility audit before generating an AI explanation.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/visibility-audit"
              className="text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              Go to Visibility Audit
            </Link>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
