import { NextResponse } from "next/server";
import { requireOrg } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const { organizationId } = await requireOrg();
  const { searchParams } = new URL(request.url);
  const orderId = searchParams.get("orderId");

  if (!orderId) {
    return NextResponse.json({ error: "No order ID provided" }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const { data: order, error } = await admin
      .from("razorpay_orders")
      .select("*")
      .eq("id", orderId)
      .eq("organization_id", organizationId)
      .maybeSingle();

    if (error || !order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    return NextResponse.json({
      id: order.id,
      amount: order.amount,
      currency: order.currency ?? "INR",
      payment_url: `https://api.razorpay.com/v1/checkout/embedded/${orderId}`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load order" },
      { status: 500 }
    );
  }
}
