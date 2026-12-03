import { createAdminClient } from "@/lib/supabase/admin";

export interface AdminPaymentRow {
  id: string;
  organizationId: string;
  organizationName: string;
  userId: string;
  userEmail: string | null;
  amount: number; // cents
  currency: "usd" | "inr";
  status: "paid" | "failed" | "refunded";
  gateway: "stripe" | "razorpay" | "paypal" | "cashfree" | "payu";
  providerPaymentId: string | null;
  description: string | null;
  createdAt: string;
}

export interface PaymentListFilters {
  q?: string;
  page: number;
  perPage?: number;
}

type PaymentRaw = {
  id: string;
  organization_id: string;
  user_id: string;
  amount: number;
  currency: string;
  status: string;
  gateway: string;
  provider_payment_id: string | null;
  description: string | null;
  created_at: string;
};

/** Module 35 — Platform superadmin: every payment across all workspaces. */
export async function listAllPayments(
  filters: PaymentListFilters
): Promise<{ rows: AdminPaymentRow[]; total: number; page: number; perPage: number }> {
  const admin = createAdminClient();
  const perPage = filters.perPage ?? 20;
  const page = Math.max(1, filters.page);
  const q = (filters.q ?? "").trim();

  let query = admin
    .from("payments")
    .select(
      "id, organization_id, user_id, amount, currency, status, gateway, provider_payment_id, description, created_at, organizations(name)",
      { count: "exact" }
    );

  if (q) {
    const term = q.replace(/[%_,()]/g, " ").trim();
    query = query.or(
      `organizations.name.ilike.%${term}%,provider_payment_id.ilike.%${term}%,description.ilike.%${term}%`
    );
  }

  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .range((page - 1) * perPage, page * perPage - 1);
  if (error) throw new Error(`Unable to load payments: ${error.message}`);

  const rows = (data ?? []) as unknown as Array<PaymentRaw & { organizations: { name: string } | null }>;

  // Resolve payer emails.
  const userIds = [...new Set(rows.map((row) => row.user_id))];
  const emailByUser = new Map<string, string>();
  if (userIds.length > 0) {
    await Promise.all(
      userIds.map(async (userId) => {
        const { data: userData } = await admin.auth.admin.getUserById(userId);
        if (userData.user?.email) emailByUser.set(userId, userData.user.email);
      })
    );
  }

  return {
    rows: rows.map((row) => ({
      id: row.id,
      organizationId: row.organization_id,
      organizationName: row.organizations?.name ?? "(unknown workspace)",
      userId: row.user_id,
      userEmail: emailByUser.get(row.user_id) ?? null,
      amount: row.amount,
      currency: row.currency as "usd" | "inr",
      status: row.status as "paid" | "failed" | "refunded",
      gateway: row.gateway as AdminPaymentRow["gateway"],
      providerPaymentId: row.provider_payment_id,
      description: row.description,
      createdAt: row.created_at,
    })),
    total: count ?? rows.length,
    page,
    perPage,
  };
}
