import { supabaseAdmin } from "@/integrations/supabase/admin";
import type { Json } from "@/integrations/supabase/database.types";
import { auditSummary, type AuditAction, type AuditDiff, type AuditEntity } from "./audit";

// Değişiklik geçmişine yazar (service role). Bildirim gibi: yazılamazsa asıl
// işlem geri alınmaz, yalnızca loglanır.

export interface AuditEntry {
  committeeId: string;
  periodId: string | null;
  actorId: string;
  entity: AuditEntity;
  entityId?: string | null;
  action: AuditAction;
  summary: string;
  diff?: AuditDiff | Record<string, unknown> | null;
}

export async function logCommitteeAudit(entries: AuditEntry | AuditEntry[]): Promise<void> {
  const list = Array.isArray(entries) ? entries : [entries];
  if (list.length === 0) return;
  const { error } = await supabaseAdmin.from("committee_audit_log").insert(
    list.map((e) => ({
      committee_id: e.committeeId,
      period_id: e.periodId,
      actor_id: e.actorId,
      entity: e.entity,
      entity_id: e.entityId ?? null,
      action: e.action,
      summary: auditSummary(e.summary),
      diff: (e.diff ?? null) as Json,
    })),
  );
  if (error) console.error("committee audit log failed:", error.message);
}
