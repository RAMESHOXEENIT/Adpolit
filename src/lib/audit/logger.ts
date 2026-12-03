import type { JsonBase } from "@/types/database";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Module 37 — Audit Logs
 * Tracks: login, ad connection/disconnection, permission changes,
 * recommendation decisions, account changes, AI tool calls, syncs.
 *
 * Audit writes use the admin client so they succeed even when RLS would
 * block the actor, but they ALWAYS record the acting user and org.
 */

export interface AuditEntry {
  organizationId: string | null;
  actorUserId: string | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  metadata?: JsonBase;
  ipAddress?: string | null;
}

export async function writeAuditLog(entry: AuditEntry): Promise<void> {
  try {
    const admin = createAdminClient();
    await admin.from("audit_logs").insert({
      organization_id: entry.organizationId,
      actor_user_id: entry.actorUserId,
      action: entry.action,
      entity_type: entry.entityType ?? null,
      entity_id: entry.entityId ?? null,
      metadata: entry.metadata ?? {},
      ip_address: entry.ipAddress ?? null,
    });
  } catch (err) {
    // Never break the main flow because of logging; surface in monitoring instead.
    console.error("[audit] failed to write log", err);
  }
}
