import { sql } from "drizzle-orm";
import { check, index, numeric, pgEnum, pgPolicy, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const tenantStatus = pgEnum("tenant_status", ["pending", "active", "suspended"]);
export const storeStatus = pgEnum("store_status", ["pending", "approved", "suspended"]);

export const platformSettings = pgTable(
  "platform_settings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    normalCourierPerKm: numeric("normal_courier_per_km", { precision: 10, scale: 2 }).notNull().default("3.00"),
    rainyCourierPerKm: numeric("rainy_courier_per_km", { precision: 10, scale: 2 }).notNull().default("6.00"),
    defaultCommissionPercent: numeric("default_commission_percent", { precision: 5, scale: 2 }).notNull().default("12.00"),
    cardFeePercent: numeric("card_fee_percent", { precision: 5, scale: 2 }).notNull().default("0.00"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("platform_settings_commission_ck", sql`${t.defaultCommissionPercent} BETWEEN 0 AND 100 AND ${t.cardFeePercent} BETWEEN 0 AND 100`),
    check("platform_settings_courier_rates_ck", sql`${t.normalCourierPerKm} > 0 AND ${t.rainyCourierPerKm} >= ${t.normalCourierPerKm}`),
    pgPolicy("platform_settings_platform_manage", {
      for: "all",
      using: sql`app_is_platform()`,
      withCheck: sql`app_is_platform()`,
    }),
  ],
);

// Funções app_is_platform() e app_current_tenant() são criadas na migration 0000 (rls_helpers).
export const tenants = pgTable(
  "tenants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    status: tenantStatus("status").notNull().default("pending"),
    cnpj: text("cnpj"),
    commissionPercent: numeric("commission_percent", { precision: 5, scale: 2 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("tenants_slug_uq").on(t.slug),
    uniqueIndex("tenants_cnpj_uq").on(t.cnpj),
    check("tenants_cnpj_ck", sql`${t.cnpj} IS NULL OR ${t.cnpj} ~ '^[0-9]{14}$'`),
    check("tenants_commission_ck", sql`${t.commissionPercent} IS NULL OR ${t.commissionPercent} BETWEEN 0 AND 100`),
    pgPolicy("tenants_isolation", {
      for: "all",
      using: sql`app_is_platform() OR id = app_current_tenant()`,
      withCheck: sql`app_is_platform()`,
    }),
    pgPolicy("tenants_public_active_read", {
      for: "select",
      using: sql`COALESCE(current_setting('app.scope', true), '') IN ('', 'anonymous') AND ${t.status} = 'active'`,
    }),
  ],
);

export const stores = pgTable(
  "stores",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    status: storeStatus("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("stores_tenant_slug_uq").on(t.tenantId, t.slug),
    // Permite FK composta (store_id, tenant_id) em outras tabelas: a loja sempre pertence ao tenant declarado.
    unique("stores_id_tenant_uq").on(t.id, t.tenantId),
    index("stores_tenant_idx").on(t.tenantId),
    pgPolicy("stores_isolation", {
      for: "all",
      using: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
      withCheck: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
    }),
    pgPolicy("stores_public_approved_read", {
      for: "select",
      using: sql`COALESCE(current_setting('app.scope', true), '') IN ('', 'anonymous')
        AND ${t.status} = 'approved' AND EXISTS (
        SELECT 1 FROM tenants tn
        WHERE tn.id = ${t.tenantId} AND tn.status = 'active'
      )`,
    }),
  ],
);
