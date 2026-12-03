import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

import { requireSuperadmin } from "@/lib/auth/guards";
import { writeAuditLog } from "@/lib/audit/logger";
import {
  connectStripe,
  getSavedStripeSecretKey,
  getStripeConnectStatus,
} from "@/lib/billing/stripe-connect";

/** GET — current Stripe connection + webhook endpoint status. */
export async function GET() {
  await requireSuperadmin();
  try {
    return NextResponse.json({ status: await getStripeConnectStatus() });
  } catch (error) {
    console.error("Unable to load Stripe connection status", error);
    return NextResponse.json({ error: "Unable to load Stripe connection status." }, { status: 500 });
  }
}

/**
 * POST — one-click Stripe connect.
 * Body: { secretKey?: string }. When `secretKey` is omitted, the saved key is
 * reused (e.g. to re-run webhook setup after changing NEXT_PUBLIC_APP_URL).
 */
export async function POST(request: Request) {
  const { user } = await requireSuperadmin();
  let body: { secretKey?: unknown };
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  try {
    const secretKey =
      typeof body.secretKey === "string" && body.secretKey.trim()
        ? body.secretKey
        : await getSavedStripeSecretKey();

    const result = await connectStripe(secretKey);

    await writeAuditLog({
      organizationId: null,
      actorUserId: user.id,
      action: "billing.stripe_connected",
      entityType: "payment_gateway",
      entityId: "stripe",
      metadata: {
        environment: result.status.environment,
        webhookCreated: result.webhookCreated,
        webhookUrl: result.status.webhookUrl,
      },
    });

    revalidatePath("/admin/billing");
    return NextResponse.json(result);
  } catch (error) {
    console.error("Stripe connect failed", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to connect Stripe." },
      { status: 400 }
    );
  }
}
