import { NextResponse } from "next/server";

import { requirePermission } from "@/lib/auth/guards";
import { reportToCsv, reportToPdf, exportFilename } from "@/lib/reports/export";
import type { Report } from "@/types/database";

/** Module 31 — Export an organization-scoped report as CSV or PDF. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { supabase, organizationId } = await requirePermission("reports:view");
  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format") ?? "csv";
  if (format !== "csv" && format !== "pdf") {
    return NextResponse.json({ error: "format must be csv or pdf" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("reports")
    .select("*")
    .eq("id", id)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const report = data as Report;
  if (report.status !== "ready") {
    return NextResponse.json({ error: "Only ready reports can be exported" }, { status: 409 });
  }

  const sections =
    (report.content as unknown as { sections?: Array<{ heading: string; content: string | string[] }> })
      ?.sections ?? [];
  const filename = exportFilename(report.title, format);
  if (format === "pdf") {
    const pdf = await reportToPdf(report.title, report.period_start, report.period_end, sections);
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  }
  const csv = reportToCsv(sections);

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
