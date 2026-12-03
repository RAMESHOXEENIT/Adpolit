import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

import { requireSuperadmin } from "@/lib/auth/guards";
import { updatePlanPrice } from "@/lib/billing/plans";
import { isPaidPlan } from "@/lib/billing/stripe";

export async function POST(request: Request) {
  await requireSuperadmin();

  let body: { plan?: unknown; monthlyPriceUsd?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (
    typeof body.plan !== "string" ||
    !isPaidPlan(body.plan) ||
    typeof body.monthlyPriceUsd !== "number" ||
    !Number.isSafeInteger(body.monthlyPriceUsd) ||
    body.monthlyPriceUsd < 1 ||
    body.monthlyPriceUsd > 100000
  ) {
    return NextResponse.json(
      { error: "Choose Pro or Agency and enter a whole USD monthly price from $1 to $100,000." },
      { status: 400 }
    );
  }

  try {
    await updatePlanPrice(body.plan, body.monthlyPriceUsd);
    revalidatePath("/");
    revalidatePath("/settings/billing");
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Unable to update subscription plan price", error);
    const message = error instanceof Error ? error.message : "Unable to update plan price";
    const userMessage = /invalid api key|authentication/i.test(message)
      ? "Stripe rejected the configured secret key. Save a valid Stripe secret key and webhook secret in Platform admin → Plans & pricing, enable Stripe, then retry."
      : message;
    return NextResponse.json(
      { error: userMessage },
      { status: 500 }
    );
  }
}
