import { NextResponse } from "next/server";

import { executeApprovedAction } from "@/lib/actions/controller";
import { requirePermission } from "@/lib/auth/guards";
import { FEATURES } from "@/lib/config/features";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!FEATURES.adActions) return NextResponse.json({ error: "Ad actions are not enabled" }, { status: 404 });
  const { organizationId, user } = await requirePermission("actions:approve");
  const { id } = await params;
  try {
    await executeApprovedAction(organizationId, id, user.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 409 });
  }
}
