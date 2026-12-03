import { NextResponse } from "next/server";

import { requireOrg } from "@/lib/auth/guards";
import { getUsage } from "@/lib/usage/tracker";

/** Module 36 — usage snapshot for the current organization. */
export async function GET() {
  const { organizationId } = await requireOrg();
  const usage = await getUsage(organizationId);

  return NextResponse.json({ usage });
}
