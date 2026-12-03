import { NextResponse } from "next/server";
import { requireOrg } from "@/lib/auth/guards";
import { listPaymentGateways } from "@/lib/billing/gateways";

/** Module 35 — list enabled payment gateways for the public checkout selector. */
export async function GET() {
  await requireOrg();
  try {
    const gateways = await listPaymentGateways();
    const enabled = gateways.filter((row) => row.enabled);
    return NextResponse.json({ gateways: enabled });
  } catch (error) {
    console.error("Unable to load enabled payment gateways", error);
    return NextResponse.json(
      { error: "Unable to load payment gateways." },
      { status: 500 }
    );
  }
}