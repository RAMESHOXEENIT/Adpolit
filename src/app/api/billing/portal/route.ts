import { NextResponse } from "next/server";

import { requireOrg } from "@/lib/auth/guards";
import { createCustomerPortal, hasStripeSettings } from "@/lib/billing/stripe";

export async function POST() {
  const { supabase, organizationId, role } = await requireOrg();
  if (role !== "owner") {
    return NextResponse.json({ error: "Only the owner can manage billing" }, { status: 403 });
  }
  if (!(await hasStripeSettings())) {
    return NextResponse.json({ error: "Stripe billing is not configured" }, { status: 503 });
  }

  try {
    const { data: billing, error } = await supabase
      .from("billing_customers")
      .select("stripe_customer_id")
      .eq("organization_id", organizationId)
      .maybeSingle();
    if (error) throw new Error(`Failed to load billing account: ${error.message}`);
    if (!billing?.stripe_customer_id) {
      return NextResponse.json({ error: "No Stripe customer exists for this organization yet" }, { status: 409 });
    }
    const url = await createCustomerPortal(billing.stripe_customer_id);
    return NextResponse.json({ url });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
