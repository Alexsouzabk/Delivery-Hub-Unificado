import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  integer,
  index,
  numeric,
  pgPolicy,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { stores } from "./platform";

export const storeSettings = pgTable(
  "store_settings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    storeId: uuid("store_id").notNull(),
    description: text("description").notNull().default(""),
    phone: text("phone"),
    address: text("address").notNull().default(""),
    city: text("city").notNull().default(""),
    state: text("state").notNull().default(""),
    postalCode: text("postal_code").notNull().default(""),
    latitude: numeric("latitude", { precision: 9, scale: 6 }),
    longitude: numeric("longitude", { precision: 9, scale: 6 }),
    defaultCourierEarning: numeric("default_courier_earning", { precision: 10, scale: 2 }).notNull().default("0"),
    deliveryFee: numeric("delivery_fee", { precision: 10, scale: 2 }).notNull().default("0"),
    minimumOrderAmount: numeric("minimum_order_amount", { precision: 10, scale: 2 }).notNull().default("0"),
    estimatedDeliveryMinutes: numeric("estimated_delivery_minutes", { precision: 3, scale: 0 }).notNull().default("45"),
    acceptingOrders: boolean("accepting_orders").notNull().default(false),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("store_settings_store_uq").on(t.storeId),
    foreignKey({
      name: "store_settings_store_tenant_fk",
      columns: [t.storeId, t.tenantId],
      foreignColumns: [stores.id, stores.tenantId],
    }).onDelete("cascade"),
    check("store_settings_delivery_fee_ck", sql`${t.deliveryFee} >= 0`),
    check("store_settings_minimum_order_ck", sql`${t.minimumOrderAmount} >= 0`),
    check("store_settings_delivery_minutes_ck", sql`${t.estimatedDeliveryMinutes} BETWEEN 1 AND 999`),
    pgPolicy("store_settings_tenant_isolation", {
      for: "all",
      using: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
      withCheck: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
    }),
    pgPolicy("store_settings_public_read", {
      for: "select",
      using: sql`COALESCE(current_setting('app.scope', true), '') IN ('', 'anonymous') AND EXISTS (
        SELECT 1 FROM stores s
        INNER JOIN tenants t ON t.id = s.tenant_id
        WHERE s.id = ${t.storeId}
          AND s.tenant_id = ${t.tenantId}
          AND s.status = 'approved'
          AND t.status = 'active'
      )`,
    }),
  ],
);

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("categories_name_lower_uq").on(sql`lower(${t.name})`),
    uniqueIndex("categories_slug_uq").on(t.slug),
    pgPolicy("categories_public_read", { for: "select", using: sql`${t.isActive}` }),
    pgPolicy("categories_platform_manage", {
      for: "all",
      using: sql`app_is_platform()`,
      withCheck: sql`app_is_platform()`,
    }),
  ],
);

export const storeCategories = pgTable(
  "store_categories",
  {
    tenantId: uuid("tenant_id").notNull(),
    storeId: uuid("store_id").notNull(),
    categoryId: uuid("category_id").notNull().references(() => categories.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.storeId, t.categoryId] }),
    foreignKey({
      name: "store_categories_store_tenant_fk",
      columns: [t.storeId, t.tenantId],
      foreignColumns: [stores.id, stores.tenantId],
    }).onDelete("cascade"),
    index("store_categories_tenant_idx").on(t.tenantId),
    pgPolicy("store_categories_tenant_isolation", {
      for: "all",
      using: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
      withCheck: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
    }),
    pgPolicy("store_categories_public_read", {
      for: "select",
      using: sql`COALESCE(current_setting('app.scope', true), '') IN ('', 'anonymous') AND EXISTS (
        SELECT 1 FROM stores s
        INNER JOIN tenants t ON t.id = s.tenant_id
        WHERE s.id = ${t.storeId}
          AND s.tenant_id = ${t.tenantId}
          AND s.status = 'approved'
          AND t.status = 'active'
      )`,
    }),
  ],
);

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    storeId: uuid("store_id").notNull(),
    categoryId: uuid("category_id").notNull().references(() => categories.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    description: text("description").notNull().default(""),
    price: numeric("price", { precision: 10, scale: 2 }).notNull(),
    preparationTimeMinutes: integer("preparation_time_minutes").notNull().default(20),
    imageUrl: text("image_url"),
    isAvailable: boolean("is_available").notNull().default(true),
    sortOrder: numeric("sort_order", { precision: 8, scale: 0 }).notNull().default("0"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("products_store_slug_uq").on(t.storeId, t.slug),
    unique("products_id_tenant_uq").on(t.id, t.tenantId),
    unique("products_id_tenant_store_uq").on(t.id, t.tenantId, t.storeId),
    foreignKey({
      name: "products_store_tenant_fk",
      columns: [t.storeId, t.tenantId],
      foreignColumns: [stores.id, stores.tenantId],
    }).onDelete("cascade"),
    check("products_price_ck", sql`${t.price} >= 0`),
    check("products_preparation_time_ck", sql`${t.preparationTimeMinutes} BETWEEN 1 AND 180`),
    check("products_sort_order_ck", sql`${t.sortOrder} >= 0`),
    index("products_tenant_store_idx").on(t.tenantId, t.storeId),
    index("products_category_idx").on(t.categoryId),
    pgPolicy("products_tenant_isolation", {
      for: "all",
      using: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
      withCheck: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
    }),
    pgPolicy("products_public_read", {
      for: "select",
      using: sql`COALESCE(current_setting('app.scope', true), '') IN ('', 'anonymous')
        AND ${t.isAvailable} AND EXISTS (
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

export const customers = pgTable(
  "customers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
    phone: text("phone"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("customers_id_user_uq").on(t.id, t.userId),
    pgPolicy("customers_owner_isolation", {
      for: "all",
      using: sql`app_is_platform() OR user_id = app_current_user()`,
      withCheck: sql`app_is_platform() OR user_id = app_current_user()`,
    }),
  ],
);

export const customerAddresses = pgTable(
  "customer_addresses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    postalCode: text("postal_code").notNull(),
    street: text("street").notNull(),
    number: text("number").notNull(),
    complement: text("complement"),
    neighborhood: text("neighborhood").notNull(),
    city: text("city").notNull(),
    state: text("state").notNull(),
    reference: text("reference"),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("customer_addresses_customer_idx").on(t.customerId),
    uniqueIndex("customer_addresses_one_default_uq").on(t.customerId).where(sql`${t.isDefault}`),
    pgPolicy("customer_addresses_owner_isolation", {
      for: "all",
      using: sql`app_is_platform() OR EXISTS (
        SELECT 1 FROM customers c
        WHERE c.id = ${t.customerId} AND c.user_id = app_current_user()
      )`,
      withCheck: sql`app_is_platform() OR EXISTS (
        SELECT 1 FROM customers c
        WHERE c.id = ${t.customerId} AND c.user_id = app_current_user()
      )`,
    }),
  ],
);

export const customerSessions = pgTable(
  "customer_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id").notNull(),
    userId: uuid("user_id").notNull(),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }).notNull().defaultNow(),
    ip: text("ip"),
    userAgent: text("user_agent"),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "customer_sessions_customer_user_fk",
      columns: [t.customerId, t.userId],
      foreignColumns: [customers.id, customers.userId],
    }).onDelete("cascade"),
    uniqueIndex("customer_sessions_token_hash_uq").on(t.tokenHash),
    index("customer_sessions_customer_idx").on(t.customerId),
  ],
);
