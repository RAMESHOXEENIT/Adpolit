import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Platform Superadmin — organization inspection helpers.
 * SECURITY RULE: only call after requireSuperadmin().
 */

export interface AdminOrgSummary {
  id: string;
  name: string;
  industry: string | null;
  created_at: string;
  member_count: number;
  connection_count: number;
  campaign_count: number;
  owner_email: string | null;
}

export async function emailsFor(userIds: string[]): Promise<Map<string, string>> {
  const admin = createAdminClient();
  const map = new Map<string, string>();
  await Promise.all(
    [...new Set(userIds)].map(async (id) => {
      const { data } = await admin.auth.admin.getUserById(id);
      if (data.user?.email) map.set(id, data.user.email);
    })
  );
  return map;
}

export async function listAllOrganizations(): Promise<AdminOrgSummary[]> {
  const admin = createAdminClient();

  const { data: orgs } = await admin
    .from("organizations")
    .select("id, name, industry, created_at")
    .order("created_at", { ascending: false })
    .limit(200);

  const list = (orgs ?? []) as Array<{ id: string; name: string; industry: string | null; created_at: string }>;
  if (list.length === 0) return [];

  const orgIds = list.map((o) => o.id);

  const [{ data: members }, { data: connections }, { data: campaigns }] = await Promise.all([
    admin.from("organization_users").select("organization_id, user_id, role").in("organization_id", orgIds),
    admin.from("ad_connections").select("organization_id").in("organization_id", orgIds),
    admin.from("campaigns").select("organization_id").in("organization_id", orgIds),
  ]);

  const memberByOrg = new Map<string, Array<{ user_id: string; role: string }>>();
  for (const m of (members ?? []) as any[]) {
    if (!memberByOrg.has(m.organization_id)) memberByOrg.set(m.organization_id, []);
    memberByOrg.get(m.organization_id)!.push({ user_id: m.user_id, role: m.role });
  }

  const ownerIds = [...memberByOrg.values()]
    .filter((ms) => ms.some((m) => m.role === "owner"))
    .map((ms) => ms.find((m) => m.role === "owner")!.user_id);
  const emails = await emailsFor(ownerIds);

  const countBy = (rows: any[] | null, key: string) => {
    const map = new Map<string, number>();
    for (const r of rows ?? []) map.set(r[key], (map.get(r[key]) ?? 0) + 1);
    return map;
  };
  const connCount = countBy(connections as any[] | null, "organization_id");
  const campCount = countBy(campaigns as any[] | null, "organization_id");

  return list.map((o) => {
    const ms = memberByOrg.get(o.id) ?? [];
    const owner = ms.find((m) => m.role === "owner");
    return {
      ...o,
      member_count: ms.length,
      connection_count: connCount.get(o.id) ?? 0,
      campaign_count: campCount.get(o.id) ?? 0,
      owner_email: owner ? emails.get(owner.user_id) ?? null : null,
    };
  });
}

export interface AdminOrgDetail extends AdminOrgSummary {
  business_profile: Record<string, unknown> | null;
  members: Array<{ user_id: string; email: string | null; role: string; joined_at: string }>;
  connections: Array<{
    id: string;
    provider: string;
    provider_account_id: string;
    account_label: string | null;
    status: string;
    last_synced_at: string | null;
  }>;
  campaigns: Array<{
    id: string;
    name: string;
    provider: string;
    status: string;
    budget: number | null;
    currency: string;
    kpis: import("@/lib/analytics/kpi").KPIs;
  }>;
  anomalies: Array<{ id: string; metric: string; percentage_change: number; severity: string; detected_at: string }>;
  recommendations: Array<{ id: string; title: string; status: string; confidence: string; risk: string; created_at: string }>;
  recentAudit: Array<{ id: string; action: string; actor_user_id: string | null; created_at: string }>;
}

export async function getOrganizationDetail(orgId: string): Promise<AdminOrgDetail | null> {
  const admin = createAdminClient();

  const { data: org } = await admin
    .from("organizations")
    .select("id, name, industry, created_at")
    .eq("id", orgId)
    .maybeSingle();
  if (!org) return null;

  const { getPresetRange } = await import("@/lib/analytics/periods");
  const { computeFromRows } = await import("@/lib/analytics/kpi");
  const range = getPresetRange("30d");

  const [members, connections, campaigns, profile, anomalies, recommendations, audit, perf] = await Promise.all([
    admin.from("organization_users").select("user_id, role, created_at").eq("organization_id", orgId),
    admin
      .from("ad_connections")
      .select("id, provider, provider_account_id, account_label, status, last_synced_at")
      .eq("organization_id", orgId),
    admin.from("campaigns").select("id, name, provider, status, budget, currency").eq("organization_id", orgId),
    admin.from("business_profiles").select("*").eq("organization_id", orgId).maybeSingle(),
    admin
      .from("anomalies")
      .select("id, metric, percentage_change, severity, detected_at")
      .eq("organization_id", orgId)
      .order("detected_at", { ascending: false })
      .limit(10),
    admin
      .from("recommendations")
      .select("id, title, status, confidence, risk, created_at")
      .eq("organization_id", orgId)
      .order("created_at", { ascending: false })
      .limit(10),
    admin
      .from("audit_logs")
      .select("id, action, actor_user_id, created_at")
      .eq("organization_id", orgId)
      .order("created_at", { ascending: false })
      .limit(20),
    admin
      .from("performance_data")
      .select("campaign_id, spend, impressions, clicks, leads, conversions, conversion_value")
      .eq("organization_id", orgId)
      .gte("date", range.start)
      .lte("date", range.end),
  ]);

  const memberRows = (members.data ?? []) as any[];
  const emails = await emailsFor(memberRows.map((m) => m.user_id));

  const perCampaign = new Map<string, any[]>();
  for (const row of (perf.data ?? []) as any[]) {
    const id = String(row.campaign_id);
    if (!perCampaign.has(id)) perCampaign.set(id, []);
    perCampaign.get(id)!.push(row);
  }

  const campaignList = ((campaigns.data ?? []) as any[]).map((c) => ({
    id: c.id,
    name: c.name,
    provider: c.provider,
    status: c.status,
    budget: c.budget,
    currency: c.currency,
    kpis: computeFromRows(perCampaign.get(c.id) ?? []),
  }));

  const owner = memberRows.find((m) => m.role === "owner");

  return {
    id: (org as any).id,
    name: (org as any).name,
    industry: (org as any).industry,
    created_at: (org as any).created_at,
    member_count: memberRows.length,
    connection_count: ((connections.data ?? []) as any[]).length,
    campaign_count: campaignList.length,
    owner_email: owner ? emails.get(owner.user_id) ?? null : null,
    business_profile: (profile.data as any) ?? null,
    members: memberRows.map((m) => ({
      user_id: m.user_id,
      email: emails.get(m.user_id) ?? null,
      role: m.role,
      joined_at: m.created_at,
    })),
    connections: (connections.data ?? []) as any[],
    campaigns: campaignList,
    anomalies: (anomalies.data ?? []) as any[],
    recommendations: (recommendations.data ?? []) as any[],
    recentAudit: (audit.data ?? []) as any[],
  };
}
