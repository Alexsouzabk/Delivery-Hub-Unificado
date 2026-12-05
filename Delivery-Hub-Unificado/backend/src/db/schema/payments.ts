import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  jsonb,
  numeric,
  pgEnum,
  pgPolicy,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { posSales } from "./erp";
import { orders } from "./orders";
import { stores } from "./platform";

export const paymentProvider = pgEnum("payment_provider", ["none", "pix_direct", "manual", "card_acquirer"]);
export const paymentTransactionStatus = pgEnum("payment_transaction_status", [
  "pending",
  "paid",
  "failed",
  "refunded",
  "cancelled",
]);

export const storePaymentSettings = pgTable(
  "store_payment_settings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    storeId: uuid("store_id").notNull(),
    provider: paymentProvider("provider").notNull().default("none"),
    pixKey: text("pix_key"),
    pixKeyType: text("pix_key_type"),
    webhookSecretHash: text("webhook_secret_hash"),
    externalAccountReference: text("external_account_reference"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("store_payment_settings_store_uq").on(t.storeId),
    foreignKey({
      name: "store_payment_settings_store_tenant_fk",
      columns: [t.storeId, t.tenantId],
      foreignColumns: [stores.id, stores.tenantId],
    }).onDelete("cascade"),
    check("store_payment_settings_pix_ck", sql`(
      ${t.provider} = 'pix_direct' AND ${t.pixKey} IS NOT NULL
      AND length(btrim(${t.pixKey})) BETWEEN 3 AND 200
      AND ${t.pixKeyType} IS NOT NULL
    ) OR (${t.provider} <> 'pix_direct')`),
    pgPolicy("store_payment_settings_tenant_isolation", {
      for: "all",
      using: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
      withCheck: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
    }),
    pgPolicy("store_payment_settings_public_read", {
      for: "select",
      using: sql`COALESCE(current_setting('app.scope', true), '') IN ('', 'anonymous') AND EXISTS (
        SELECT 1 FROM stores s
        INNER JOIN tenants tn ON tn.id = s.tenant_id
        WHERE s.id = ${t.storeId}
          AND s.tenant_id = ${t.tenantId}
          AND s.status = 'approved'
          AND tn.status = 'active'
      )`,
    }),
  ],
);

export const paymentTransactions = pgTable(
  "payment_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    storeId: uuid("store_id").notNull(),
    orderId: uuid("order_id"),
    posSaleId: uuid("pos_sale_id"),
    provider: paymentProvider("provider").notNull(),
    status: paymentTransactionStatus("status").notNull().default("pending"),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    externalReference: text("external_reference"),
    webhookEventId: text("webhook_event_id"),
    reconciledAt: timestamp("reconciled_at", { withTimezone: true }),
    reconciledByUserId: uuid("reconciled_by_user_id"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("payment_transactions_id_tenant_store_uq").on(t.id, t.tenantId, t.storeId),
    foreignKey({
      name: "payment_transactions_store_tenant_fk",
      columns: [t.storeId, t.tenantId],
      foreignColumns: [stores.id, stores.tenantId],
    }).onDelete("restrict"),
    foreignKey({
      name: "payment_transactions_order_tenant_store_fk",
      columns: [t.orderId, t.tenantId, t.storeId],
      foreignColumns: [orders.id, orders.tenantId, orders.storeId],
    }).onDelete("restrict"),
    foreignKey({
      name: "payment_transactions_pos_tenant_store_fk",
      columns: [t.posSaleId, t.tenantId, t.storeId],
      foreignColumns: [posSales.id, posSales.tenantId, posSales.storeId],
    }).onDelete("restrict"),
    check("payment_transactions_amount_ck", sql`${t.amount} >= 0`),
    check("payment_transactions_target_ck", sql`(${t.orderId} IS NOT NULL) <> (${t.posSaleId} IS NOT NULL)`),
    check("payment_transactions_reconciliation_ck", sql`(
      ${t.status} = 'paid' AND ${t.reconciledAt} IS NOT NULL
    ) OR (
      ${t.status} <> 'paid' AND ${t.reconciledAt} IS NULL
    )`),
    uniqueIndex("payment_transactions_webhook_event_uq").on(t.tenantId, t.storeId, t.webhookEventId)
      .where(sql`${t.webhookEventId} IS NOT NULL`),
    uniqueIndex("payment_transactions_order_uq").on(t.orderId).where(sql`${t.orderId} IS NOT NULL AND ${t.status} <> 'cancelled'`),
    index("payment_transactions_store_status_created_idx").on(t.storeId, t.status, t.createdAt),
    pgPolicy("payment_transactions_tenant_isolation", {
      for: "all",
      using: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
      withCheck: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
    }),
  ],
);
