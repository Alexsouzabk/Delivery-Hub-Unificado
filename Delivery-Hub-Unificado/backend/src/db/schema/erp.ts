import { sql } from "drizzle-orm";
import {
  check,
  date,
  foreignKey,
  index,
  integer,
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
import { orderStatus } from "./orders";
import { products } from "./marketplace";
import { stores } from "./platform";
import { users } from "./auth";

const isNotCourierUser = sql`NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
)`;

export const cashRegisterStatus = pgEnum("cash_register_status", ["open", "closed"]);
export const posSaleType = pgEnum("pos_sale_type", ["onsite", "pickup", "delivery"]);
export const posSaleStatus = pgEnum("pos_sale_status", ["completed", "cancelled"]);
export const inventoryMovementKind = pgEnum("inventory_movement_kind", [
  "entry",
  "exit",
  "adjustment",
  "loss",
  "sale",
  "sale_reversal",
]);
export const cashMovementKind = pgEnum("cash_movement_kind", [
  "sale",
  "sale_reversal",
  "supply",
  "withdrawal",
  "financial_income",
  "financial_expense",
]);
export const financialEntryType = pgEnum("financial_entry_type", ["receivable", "payable"]);
export const financialEntryStatus = pgEnum("financial_entry_status", ["pending", "settled", "cancelled"]);
export const financialSettlementMethod = pgEnum("financial_settlement_method", ["cash", "manual"]);

export const cashRegisters = pgTable(
  "cash_registers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    storeId: uuid("store_id").notNull(),
    operatorUserId: uuid("operator_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    status: cashRegisterStatus("status").notNull().default("open"),
    openingCash: numeric("opening_cash", { precision: 12, scale: 2 }).notNull(),
    closingExpected: numeric("closing_expected", { precision: 12, scale: 2 }),
    closingCounted: numeric("closing_counted", { precision: 12, scale: 2 }),
    closingDifference: numeric("closing_difference", { precision: 12, scale: 2 }),
    openedAt: timestamp("opened_at", { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    closedByUserId: uuid("closed_by_user_id").references(() => users.id, { onDelete: "restrict" }),
  },
  (t) => [
    unique("cash_registers_id_tenant_store_uq").on(t.id, t.tenantId, t.storeId),
    uniqueIndex("cash_registers_store_open_uq").on(t.storeId).where(sql`${t.status} = 'open'`),
    foreignKey({
      name: "cash_registers_store_tenant_fk",
      columns: [t.storeId, t.tenantId],
      foreignColumns: [stores.id, stores.tenantId],
    }).onDelete("restrict"),
    check("cash_registers_opening_cash_ck", sql`${t.openingCash} >= 0`),
    check("cash_registers_close_values_ck", sql`${t.status} = 'open' OR (
      ${t.closedAt} IS NOT NULL AND ${t.closedByUserId} IS NOT NULL
      AND ${t.closingExpected} IS NOT NULL AND ${t.closingCounted} IS NOT NULL
      AND ${t.closingDifference} IS NOT NULL
      AND ${t.closingDifference} = ${t.closingCounted} - ${t.closingExpected}
    )`),
    index("cash_registers_store_opened_idx").on(t.storeId, t.openedAt),
    pgPolicy("cash_registers_tenant_isolation", {
      for: "all",
      using: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
      withCheck: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
    }),
  ],
);

export const posSales = pgTable(
  "pos_sales",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    storeId: uuid("store_id").notNull(),
    registerId: uuid("register_id").notNull(),
    operatorUserId: uuid("operator_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    checkoutKey: uuid("checkout_key").notNull(),
    publicNumber: text("public_number").notNull(),
    saleType: posSaleType("sale_type").notNull(),
    status: posSaleStatus("status").notNull().default("completed"),
    kitchenStatus: orderStatus("kitchen_status").notNull().default("received"),
    customerName: text("customer_name"),
    customerPhone: text("customer_phone"),
    deliveryAddress: text("delivery_address"),
    notes: text("notes"),
    subtotal: numeric("subtotal", { precision: 12, scale: 2 }).notNull(),
    deliveryFee: numeric("delivery_fee", { precision: 10, scale: 2 }).notNull().default("0"),
    discount: numeric("discount", { precision: 12, scale: 2 }).notNull().default("0"),
    total: numeric("total", { precision: 12, scale: 2 }).notNull(),
    cashReceived: numeric("cash_received", { precision: 12, scale: 2 }).notNull(),
    changeGiven: numeric("change_given", { precision: 12, scale: 2 }).notNull(),
    cancellationReason: text("cancellation_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    statusUpdatedAt: timestamp("status_updated_at", { withTimezone: true }).notNull().defaultNow(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  },
  (t) => [
    unique("pos_sales_id_tenant_store_uq").on(t.id, t.tenantId, t.storeId),
    unique("pos_sales_register_checkout_uq").on(t.registerId, t.checkoutKey),
    uniqueIndex("pos_sales_store_number_uq").on(t.storeId, t.publicNumber),
    foreignKey({
      name: "pos_sales_store_tenant_fk",
      columns: [t.storeId, t.tenantId],
      foreignColumns: [stores.id, stores.tenantId],
    }).onDelete("restrict"),
    foreignKey({
      name: "pos_sales_register_tenant_store_fk",
      columns: [t.registerId, t.tenantId, t.storeId],
      foreignColumns: [cashRegisters.id, cashRegisters.tenantId, cashRegisters.storeId],
    }).onDelete("restrict"),
    check("pos_sales_subtotal_ck", sql`${t.subtotal} >= 0`),
    check("pos_sales_delivery_fee_ck", sql`${t.deliveryFee} >= 0`),
    check("pos_sales_discount_ck", sql`${t.discount} >= 0 AND ${t.discount} <= ${t.subtotal}`),
    check("pos_sales_total_ck", sql`${t.total} = ${t.subtotal} + ${t.deliveryFee} - ${t.discount}`),
    check("pos_sales_cash_ck", sql`${t.cashReceived} >= ${t.total} AND ${t.changeGiven} = ${t.cashReceived} - ${t.total}`),
    check("pos_sales_delivery_address_ck", sql`${t.saleType} <> 'delivery' OR (
      ${t.deliveryAddress} IS NOT NULL AND length(btrim(${t.deliveryAddress})) > 0
    )`),
    check("pos_sales_cancel_reason_ck", sql`${t.status} <> 'cancelled' OR (
      ${t.cancellationReason} IS NOT NULL AND length(btrim(${t.cancellationReason})) BETWEEN 5 AND 500
      AND ${t.cancelledAt} IS NOT NULL
    )`),
    index("pos_sales_store_created_idx").on(t.storeId, t.createdAt),
    index("pos_sales_register_created_idx").on(t.registerId, t.createdAt),
    index("pos_sales_kitchen_idx").on(t.storeId, t.kitchenStatus, t.createdAt),
    pgPolicy("pos_sales_tenant_read", {
      for: "select",
      using: sql`app_is_platform()
        OR (tenant_id = app_current_tenant() AND ${isNotCourierUser})
        OR EXISTS (
          SELECT 1 FROM delivery_jobs j
          INNER JOIN couriers c ON c.id = j.courier_id
          WHERE j.pos_sale_id = ${t.id} AND j.tenant_id = ${t.tenantId}
            AND j.store_id = ${t.storeId} AND c.user_id = app_current_user()
        )`,
    }),
    pgPolicy("pos_sales_tenant_insert", {
      for: "insert",
      withCheck: sql`tenant_id = app_current_tenant() AND ${isNotCourierUser}
        AND status = 'completed' AND kitchen_status = 'received'`,
    }),
    pgPolicy("pos_sales_tenant_update", {
      for: "update",
      using: sql`tenant_id = app_current_tenant() AND ${isNotCourierUser}`,
      withCheck: sql`tenant_id = app_current_tenant() AND ${isNotCourierUser}`,
    }),
    pgPolicy("pos_sales_assigned_courier_update", {
      for: "update",
      using: sql`kitchen_status IN ('awaiting_courier', 'picked_up', 'in_transit') AND EXISTS (
        SELECT 1 FROM delivery_jobs j
        INNER JOIN couriers c ON c.id = j.courier_id
        WHERE j.pos_sale_id = ${t.id} AND j.tenant_id = ${t.tenantId}
          AND j.store_id = ${t.storeId} AND j.status IN ('accepted', 'picked_up', 'in_transit')
          AND c.user_id = app_current_user()
      )`,
      withCheck: sql`kitchen_status IN ('picked_up', 'in_transit', 'delivered') AND EXISTS (
        SELECT 1 FROM delivery_jobs j
        INNER JOIN couriers c ON c.id = j.courier_id
        WHERE j.pos_sale_id = ${t.id} AND j.tenant_id = ${t.tenantId}
          AND j.store_id = ${t.storeId} AND j.status IN ('accepted', 'picked_up', 'in_transit')
          AND c.user_id = app_current_user()
      )`,
    }),
  ],
);

export const posSaleItems = pgTable(
  "pos_sale_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    saleId: uuid("sale_id").notNull(),
    tenantId: uuid("tenant_id").notNull(),
    storeId: uuid("store_id").notNull(),
    productId: uuid("product_id").notNull(),
    productName: text("product_name").notNull(),
    unitPrice: numeric("unit_price", { precision: 10, scale: 2 }).notNull(),
    quantity: integer("quantity").notNull(),
    lineTotal: numeric("line_total", { precision: 12, scale: 2 }).notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "pos_sale_items_sale_tenant_store_fk",
      columns: [t.saleId, t.tenantId, t.storeId],
      foreignColumns: [posSales.id, posSales.tenantId, posSales.storeId],
    }).onDelete("cascade"),
    foreignKey({
      name: "pos_sale_items_product_tenant_store_fk",
      columns: [t.productId, t.tenantId, t.storeId],
      foreignColumns: [products.id, products.tenantId, products.storeId],
    }).onDelete("restrict"),
    check("pos_sale_items_quantity_ck", sql`${t.quantity} BETWEEN 1 AND 50`),
    check("pos_sale_items_unit_price_ck", sql`${t.unitPrice} >= 0`),
    check("pos_sale_items_total_ck", sql`${t.lineTotal} = ${t.unitPrice} * ${t.quantity}`),
    index("pos_sale_items_sale_idx").on(t.saleId),
    pgPolicy("pos_sale_items_parent_visibility", {
      for: "all",
      using: sql`EXISTS (
        SELECT 1 FROM pos_sales s WHERE s.id = ${t.saleId} AND s.tenant_id = ${t.tenantId}
          AND s.store_id = ${t.storeId} AND (
            app_is_platform()
            OR (s.tenant_id = app_current_tenant() AND ${isNotCourierUser})
            OR EXISTS (
              SELECT 1 FROM delivery_jobs j
              INNER JOIN couriers c ON c.id = j.courier_id
              WHERE j.pos_sale_id = s.id AND j.tenant_id = s.tenant_id
                AND j.store_id = s.store_id AND c.user_id = app_current_user()
            )
          )
      )`,
      withCheck: sql`EXISTS (
        SELECT 1 FROM pos_sales s WHERE s.id = ${t.saleId} AND s.tenant_id = ${t.tenantId}
          AND s.store_id = ${t.storeId} AND (
            app_is_platform() OR (s.tenant_id = app_current_tenant() AND ${isNotCourierUser})
          )
      )`,
    }),
  ],
);

export const inventory = pgTable(
  "inventory",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    storeId: uuid("store_id").notNull(),
    productId: uuid("product_id").notNull(),
    quantity: numeric("quantity", { precision: 12, scale: 3 }).notNull().default("0"),
    minimumQuantity: numeric("minimum_quantity", { precision: 12, scale: 3 }).notNull().default("0"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("inventory_product_tenant_store_uq").on(t.productId, t.tenantId, t.storeId),
    foreignKey({
      name: "inventory_product_tenant_store_fk",
      columns: [t.productId, t.tenantId, t.storeId],
      foreignColumns: [products.id, products.tenantId, products.storeId],
    }).onDelete("restrict"),
    check("inventory_quantity_ck", sql`${t.quantity} >= 0`),
    check("inventory_minimum_ck", sql`${t.minimumQuantity} >= 0`),
    index("inventory_store_quantity_idx").on(t.storeId, t.quantity),
    pgPolicy("inventory_tenant_isolation", {
      for: "all",
      using: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
      withCheck: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
    }),
  ],
);

export const inventoryMovements = pgTable(
  "inventory_movements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    storeId: uuid("store_id").notNull(),
    productId: uuid("product_id").notNull(),
    saleId: uuid("sale_id"),
    actorUserId: uuid("actor_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    kind: inventoryMovementKind("kind").notNull(),
    quantityDelta: numeric("quantity_delta", { precision: 12, scale: 3 }).notNull(),
    quantityAfter: numeric("quantity_after", { precision: 12, scale: 3 }).notNull(),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "inventory_movements_product_tenant_store_fk",
      columns: [t.productId, t.tenantId, t.storeId],
      foreignColumns: [inventory.productId, inventory.tenantId, inventory.storeId],
    }).onDelete("restrict"),
    foreignKey({
      name: "inventory_movements_sale_tenant_store_fk",
      columns: [t.saleId, t.tenantId, t.storeId],
      foreignColumns: [posSales.id, posSales.tenantId, posSales.storeId],
    }).onDelete("restrict"),
    check("inventory_movements_quantity_ck", sql`${t.quantityAfter} >= 0`),
    check("inventory_movements_sale_reference_ck", sql`${t.kind} NOT IN ('sale', 'sale_reversal') OR ${t.saleId} IS NOT NULL`),
    index("inventory_movements_product_created_idx").on(t.productId, t.createdAt),
    index("inventory_movements_store_created_idx").on(t.storeId, t.createdAt),
    pgPolicy("inventory_movements_tenant_isolation", {
      for: "all",
      using: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
      withCheck: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
    }),
  ],
);

export const financialEntries = pgTable(
  "financial_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    storeId: uuid("store_id").notNull(),
    entryType: financialEntryType("entry_type").notNull(),
    status: financialEntryStatus("status").notNull().default("pending"),
    title: text("title").notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    dueDate: date("due_date"),
    settledAt: timestamp("settled_at", { withTimezone: true }),
    settlementMethod: financialSettlementMethod("settlement_method"),
    settledByUserId: uuid("settled_by_user_id").references(() => users.id, { onDelete: "restrict" }),
    createdByUserId: uuid("created_by_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("financial_entries_id_tenant_store_uq").on(t.id, t.tenantId, t.storeId),
    foreignKey({
      name: "financial_entries_store_tenant_fk",
      columns: [t.storeId, t.tenantId],
      foreignColumns: [stores.id, stores.tenantId],
    }).onDelete("restrict"),
    check("financial_entries_amount_ck", sql`${t.amount} > 0`),
    check("financial_entries_settlement_ck", sql`(
      ${t.status} = 'settled' AND ${t.settledAt} IS NOT NULL
      AND ${t.settlementMethod} IS NOT NULL AND ${t.settledByUserId} IS NOT NULL
    ) OR (
      ${t.status} <> 'settled' AND ${t.settledAt} IS NULL
      AND ${t.settlementMethod} IS NULL AND ${t.settledByUserId} IS NULL
    )`),
    index("financial_entries_store_type_status_idx").on(t.storeId, t.entryType, t.status),
    index("financial_entries_store_due_idx").on(t.storeId, t.dueDate),
    pgPolicy("financial_entries_tenant_isolation", {
      for: "all",
      using: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
      withCheck: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
    }),
  ],
);

export const cashMovements = pgTable(
  "cash_movements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    storeId: uuid("store_id").notNull(),
    registerId: uuid("register_id").notNull(),
    saleId: uuid("sale_id"),
    financialEntryId: uuid("financial_entry_id"),
    actorUserId: uuid("actor_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    kind: cashMovementKind("kind").notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "cash_movements_register_tenant_store_fk",
      columns: [t.registerId, t.tenantId, t.storeId],
      foreignColumns: [cashRegisters.id, cashRegisters.tenantId, cashRegisters.storeId],
    }).onDelete("restrict"),
    foreignKey({
      name: "cash_movements_sale_tenant_store_fk",
      columns: [t.saleId, t.tenantId, t.storeId],
      foreignColumns: [posSales.id, posSales.tenantId, posSales.storeId],
    }).onDelete("restrict"),
    foreignKey({
      name: "cash_movements_financial_entry_fk",
      columns: [t.financialEntryId, t.tenantId, t.storeId],
      foreignColumns: [financialEntries.id, financialEntries.tenantId, financialEntries.storeId],
    }).onDelete("restrict"),
    check("cash_movements_amount_ck", sql`${t.amount} > 0`),
    check("cash_movements_reference_ck", sql`(
      ${t.kind} IN ('sale', 'sale_reversal') AND ${t.saleId} IS NOT NULL AND ${t.financialEntryId} IS NULL
    ) OR (
      ${t.kind} IN ('financial_income', 'financial_expense') AND ${t.saleId} IS NULL AND ${t.financialEntryId} IS NOT NULL
    ) OR (
      ${t.kind} IN ('supply', 'withdrawal') AND ${t.saleId} IS NULL AND ${t.financialEntryId} IS NULL
    )`),
    uniqueIndex("cash_movements_sale_kind_uq").on(t.saleId, t.kind).where(sql`${t.saleId} IS NOT NULL`),
    uniqueIndex("cash_movements_financial_kind_uq").on(t.financialEntryId, t.kind).where(sql`${t.financialEntryId} IS NOT NULL`),
    index("cash_movements_register_created_idx").on(t.registerId, t.createdAt),
    pgPolicy("cash_movements_tenant_isolation", {
      for: "all",
      using: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
      withCheck: sql`app_is_platform() OR tenant_id = app_current_tenant()`,
    }),
  ],
);

export const posSaleStatusHistory = pgTable(
  "pos_sale_status_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    saleId: uuid("sale_id").notNull(),
    tenantId: uuid("tenant_id").notNull(),
    storeId: uuid("store_id").notNull(),
    fromStatus: orderStatus("from_status"),
    toStatus: orderStatus("to_status").notNull(),
    changedByUserId: uuid("changed_by_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "pos_sale_status_history_sale_tenant_store_fk",
      columns: [t.saleId, t.tenantId, t.storeId],
      foreignColumns: [posSales.id, posSales.tenantId, posSales.storeId],
    }).onDelete("cascade"),
    check("pos_sale_status_history_cancel_reason_ck", sql`${t.toStatus} <> 'cancelled' OR (
      ${t.reason} IS NOT NULL AND length(btrim(${t.reason})) BETWEEN 5 AND 500
    )`),
    index("pos_sale_status_history_sale_created_idx").on(t.saleId, t.createdAt),
    pgPolicy("pos_sale_status_history_visibility", {
      for: "all",
      using: sql`EXISTS (
        SELECT 1 FROM pos_sales s WHERE s.id = ${t.saleId} AND s.tenant_id = ${t.tenantId}
          AND s.store_id = ${t.storeId} AND (
            app_is_platform()
            OR (s.tenant_id = app_current_tenant() AND ${isNotCourierUser})
            OR EXISTS (
              SELECT 1 FROM delivery_jobs j
              INNER JOIN couriers c ON c.id = j.courier_id
              WHERE j.pos_sale_id = s.id AND j.tenant_id = s.tenant_id
                AND j.store_id = s.store_id AND c.user_id = app_current_user()
            )
          )
      )`,
      withCheck: sql`EXISTS (
        SELECT 1 FROM pos_sales s WHERE s.id = ${t.saleId} AND s.tenant_id = ${t.tenantId}
          AND s.store_id = ${t.storeId} AND (
            app_is_platform()
            OR (s.tenant_id = app_current_tenant() AND ${isNotCourierUser})
            OR EXISTS (
              SELECT 1 FROM delivery_jobs j
              INNER JOIN couriers c ON c.id = j.courier_id
              WHERE j.pos_sale_id = s.id AND j.tenant_id = s.tenant_id
                AND j.store_id = s.store_id AND c.user_id = app_current_user()
            )
          )
      )`,
    }),
  ],
);
