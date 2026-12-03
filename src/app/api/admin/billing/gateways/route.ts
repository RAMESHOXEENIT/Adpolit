import { NextResponse } from "next/server";

import { requireSuperadmin } from "@/lib/auth/guards";
import { isOauthConnectible } from "@/lib/billing/gateway-connect";
import { verifyGatewayCredentials } from "@/lib/billing/gateway-verify";
import {
  isPaymentGateway,
  listPaymentGateways,
  savePaymentGateway,
  type GatewayCredentials,
} from "@/lib/billing/gateways";

export async function GET() {
  await requireSuperadmin();
  try {
    const rows = await listPaymentGateways();
    const gateways = await Promise.all(
      rows.map(async (row) => ({
        ...row,
        oauthAvailable: await isOauthConnectible(row.gateway),
      }))
    );
    return NextResponse.json({ gateways });
  } catch (error) {
    console.error("Unable to load payment gateway settings", error);
    return NextResponse.json({ error: "Unable to load payment gateway settings." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  await requireSuperadmin();
  let body: {
    gateway?: unknown;
    enabled?: unknown;
    environment?: unknown;
    credentials?: unknown;
    verify?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (
    !isPaymentGateway(body.gateway) ||
    typeof body.enabled !== "boolean" ||
    (body.environment !== "test" && body.environment !== "live") ||
    !body.credentials ||
    typeof body.credentials !== "object" ||
    Array.isArray(body.credentials) ||
    Object.values(body.credentials).some((value) => typeof value !== "string" || value.length > 4096) ||
    Object.keys(body.credentials).some((key) => !/^[a-zA-Z0-9]+$/.test(key))
  ) {
    return NextResponse.json({ error: "Invalid gateway settings." }, { status: 400 });
  }

  // One-click connect dialog: check the keys against the provider API before
  // anything is stored. Definitive rejections block the save; unverifiable
  // providers are saved with an "unverified" flag for the UI to surface.
  let verification: "valid" | "unverified" | null = null;
  if (body.verify === true) {
    const result = await verifyGatewayCredentials(
      body.gateway,
      body.credentials as GatewayCredentials,
      body.environment
    );
    if (result.status === "invalid") {
      return NextResponse.json({ error: result.message }, { status: 400 });
    }
    verification = result.status;
  }

  try {
    await savePaymentGateway(
      body.gateway,
      body.enabled,
      body.environment,
      body.credentials as GatewayCredentials
    );
    return NextResponse.json({ success: true, verification });
  } catch (error) {
    console.error("Unable to save payment gateway settings", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to save gateway settings." },
      { status: 400 }
    );
  }
}
