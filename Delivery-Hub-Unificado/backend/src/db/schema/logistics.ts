import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgPolicy,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { stores } from "./platform";

export interface LogisticsRouteStop {
  targetType: "order" | "pos_sale";
  targetId: string;
  publicNumber: string;
  customerName: string;
  latitude: number;
  longitude: number;
}

export const deliveryZones = pgTable(
  "delivery_zones",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    storeId: uuid("store_id").notNull(),
    name: text("name").notNull(),
    postalCodePrefixes: jsonb("postal_code_prefixes").$type<string[]>().notNull().default([]),
    baseFee: numeric("base_fee", { precision: 10, scale: 2 }).notNull().default("0"),
    perKmFee: numeric("per_km_fee", { precision: 10, scale: 2 }).notNull().default("0"),
    maxDistanceKm: numeric("max_distance_km", { precision: 8, scale: 2 }).notNull().default("10"),
    weatherAdjustmentPercent: numeric("weather_adjustment_percent", { precision: 5, scale: 2 }).notNull().default("0"),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "delivery_zones_store_tenant_fk",
      columns: [t.storeId, t.tenantId],
      foreignColumns: [stores.id, stores.tenantId],
    }).onDelete("cascade"),
    uniqueIndex("delivery_zones_store_name_uq").on(t.storeId, sql`lower(${t.name})`),
    index("delivery_zones_store_active_idx").on(t.storeId, t.isActive, t.sortOrder),
    check("delivery_zones_fees_ck", sql`${t.baseFee} >= 0 AND ${t.perKmFee} >= 0`),
    check("delivery_zones_max_distance_ck", sql`${t.maxDistanceKm} > 0 AND ${t.maxDistanceKm} <= 1000`),
    check("delivery_zones_weather_adjustment_ck", sql`${t.weatherAdjustmentPercent} BETWEEN -100 AND 100`),
    check("delivery_zones_sort_ck", sql`${t.sortOrder} >= 0`),
    pgPolicy("delivery_zones_tenant_isolation", {
      for: "all",
      using: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
      withCheck: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
    }),
  ],
);
