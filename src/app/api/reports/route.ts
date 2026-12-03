import { NextResponse } from "next/server";

import { requirePermission } from "@/lib/auth/guards";
import { generateReport, type ReportType } from "@/lib/reports/weekly";
import { getUsage, recordUsage, wouldExceedLimit } from "@/lib/usage/tracker";
import { notify } from "@/lib/notifications/service";
import { withMonitoring } from "@/lib/monitoring";

const VALID_TYPES = new Set<ReportType>([
  "weekly",
  "monthly",
  "campaign",
  "lead_generation",
  "executive",
  "custom",
]);

/** Module 30/31 — generate a report. */
export async function POST(request: Request) {
  try {
    const { organizationId, user } = await requirePermission("reports:create");
    const usage = await getUsage(organizationId);
    if (wouldExceedLimit(usage, "reports")) {
      return NextResponse.json(
        { error: "Monthly report limit reached. Upgrade your plan to generate more reports." },
        { status: 429 }
      );
    }
    const body = (await request.json().catch(() => ({}))) as { type?: string };
    const type = (body.type ?? "weekly") as ReportType;
    if (!VALID_TYPES.has(type)) {
      return NextResponse.json({ error: "Invalid report type" }, { status: 400 });
    }

    const report = await withMonitoring("report.generate", () =>
      generateReport({ organizationId, userId: user.id, type })
    );

    await recordUsage({ organizationId, metric: "report_generated" });
    await notify({
      organizationId,
      type: "weekly_report_ready",
      title: "Your report is ready",
      body: report?.title,
    });

    return NextResponse.json({ report });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

/** Module 31 — list existing reports. */
export async function GET() {
  const { supabase, organizationId } = await requirePermission("reports:view");
  const { data } = await supabase
    .from("reports")
    .select("id, type, title, period_start, period_end, status, created_at")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(50);
  return NextResponse.json({ reports: data ?? [] });
}
