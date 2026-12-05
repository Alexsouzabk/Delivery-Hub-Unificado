import "server-only";
import { auditLogs } from "@/db/schema";
import type { Tx } from "@/db";

export interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
}

export interface AuditEntry {
  action: string; // ex.: "tenant.created", "auth.login.success"
  entityType: string;
  entityId?: string | null;
  tenantId?: string | null;
  storeId?: string | null;
  actorUserId?: string | null;
  metadata?: Record<string, unknown>;
  meta?: RequestMeta;
}

/**
 * Grava auditoria dentro da MESMA transação da operação auditada:
 * se a operação falhar e der rollback, o registro também some (e vice-versa, nunca há ação sem log).
 */
export async function recordAudit(tx: Tx, entry: AuditEntry): Promise<void> {
  await tx.insert(auditLogs).values({
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    tenantId: entry.tenantId ?? null,
    storeId: entry.storeId ?? null,
    actorUserId: entry.actorUserId ?? null,
    metadata: entry.metadata ?? null,
    ip: entry.meta?.ip ?? null,
    userAgent: entry.meta?.userAgent?.slice(0, 300) ?? null,
  });
}
