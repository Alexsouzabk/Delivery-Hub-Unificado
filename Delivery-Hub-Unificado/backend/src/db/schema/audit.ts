import { sql } from "drizzle-orm";
import { index, jsonb, pgPolicy, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { tenants } from "./platform";

// Append-only: a role da aplicação recebe apenas SELECT e INSERT (ver migration de grants).
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").references(() => tenants.id, { onDelete: "restrict" }),
    storeId: uuid("store_id"),
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "restrict" }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("audit_logs_tenant_created_idx").on(t.tenantId, t.createdAt),
    index("audit_logs_actor_idx").on(t.actorUserId),
    pgPolicy("audit_logs_select", {
      for: "select",
      using: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
    }),
    // tenant_id nulo = evento sem tenant (ex.: falha de login); só a plataforma lê esses registros.
    pgPolicy("audit_logs_insert", {
      for: "insert",
      withCheck: sql`tenant_id IS NULL OR tenant_id = app_current_tenant() OR app_is_platform()`,
    }),
  ],
);
