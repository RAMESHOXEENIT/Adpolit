import type { OrgRole } from "@/types/database";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Module 40 — Agency Management (Phase 16)
 *
 * Agency → Client 1 (Google/Meta), Client 2 (Google/Meta), ...
 * Features: multiple clients, client switching, team members,
 * client permissions, client reports, white labeling, client portal,
 * approval workflows.
 *
 * v1 models each client as its own organization; the agency relationship
 * is captured in `agencies` + `agency_clients` (see migration 0008).
 * All existing RLS still applies — a client org's data is never visible
 * to another client org.
 */

export interface AgencyClient {
  client_organization_id: string;
  client_name: string;
  role: OrgRole;
  connected_accounts: number;
}

export async function listAgencyClients(agencyOrganizationId: string): Promise<AgencyClient[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("agency_clients")
    .select(
      "client_organization_id, role, client:organizations!agency_clients_client_organization_id_fkey(name, id)"
    )
    .eq("agency_organization_id", agencyOrganizationId);
  if (error) throw new Error(`Failed to load agency clients: ${error.message}`);

  const rows = (data ?? []) as unknown as Array<{
    client_organization_id: string;
    role: OrgRole;
    client: { name: string } | null;
  }>;
  const admin = createAdminClient();
  return Promise.all(rows.map(async (row) => {
    const { count, error: countError } = await admin
      .from("ad_connections")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", row.client_organization_id)
      .in("status", ["connected", "expired"]);
    if (countError) throw new Error(`Failed to count connected accounts for client ${row.client_organization_id}: ${countError.message}`);
    return {
      client_organization_id: row.client_organization_id,
      client_name: row.client?.name ?? "Client",
      role: row.role,
      connected_accounts: count ?? 0,
    };
  }));
}

/** Client consent, white-label updates, and client-portal workflows are not yet exposed. */
