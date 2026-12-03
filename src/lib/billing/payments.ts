import { createClient } from "@/lib/supabase/server";

export interface PaymentRow {
  id: string;
  amount: number; // cents
  currency: "usd" | "inr";
  status: "paid" | "failed" | "refunded";
  gateway: "stripe" | "razorpay" | "paypal" | "cashfree" | "payu";
  providerPaymentId: string | null;
  description: string | null;
  createdAt: string;
}

/** Module 35 — Payment history for the current user's workspace.
 *
 * RLS on `payments` allows workspace owners to read their own org's payments,
 * so the server client bound to the current session is sufficient.
 */
export async function listOrganizationPayments(
  organizationId: string
): Promise<PaymentRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payments")
    .select(
      "id, amount, currency, status, gateway, provider_payment_id, description, created_at"
    )
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Unable to load payments: ${error.message}`);
  return (data ?? []).map((row) => ({
    id: row.id,
    amount: row.amount,
    currency: row.currency,
    status: row.status,
    gateway: row.gateway,
    providerPaymentId: row.provider_payment_id,
    description: row.description,
    createdAt: row.created_at,
  }));
}
