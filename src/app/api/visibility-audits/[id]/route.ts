import { NextResponse } from "next/server";

import { requirePermission } from "@/lib/auth/guards";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { supabase, organizationId } = await requirePermission("reports:create");
  const { id } = await params;

  const { data, error } = await supabase
    .from("visibility_audits")
    .delete()
    .eq("id", id)
    .eq("organization_id", organizationId)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Unable to delete visibility audit", error);
    return NextResponse.json({ error: "Unable to delete this visibility audit." }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "Visibility audit not found." }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}
