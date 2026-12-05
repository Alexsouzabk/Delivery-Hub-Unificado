import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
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
import { users } from "./auth";
import { customers, products } from "./marketplace";
import { stores, tenants } from "./platform";

const isNotCourierUser = sql`NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
)`;

export const orderStatus = pgEnum("order_status", [
  "received",
  "confirmed",
  "preparing",
  "ready",
  "awaiting_courier",
  "picked_up",
  "in_transit",
  "delivered",
  "cancelled",
]);
export const orderPaymentStatus = pgEnum("order_payment_status", [
  "not_processed",
  "pending",
  "paid",
  "failed",
  "refunded",
]);

export interface DeliveryAddressSnapshot {
  label: string;
  postalCode: string;
  street: string;
  number: string;
  complement: string | null;
  neighborhood: string;
  city: string;
  state: string;
  reference: string | null;
}

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    storeId: uuid("store_id").notNull(),
    storeName: text("store_name").notNull(),
    customerId: uuid("customer_id").notNull(),
    customerUserId: uuid("customer_user_id").notNull(),
    checkoutKey: uuid("checkout_key").notNull(),
    publicNumber: text("public_number").notNull(),
    status: orderStatus("status").notNull().default("received"),
    paymentStatus: orderPaymentStatus("payment_status").notNull().default("not_processed"),
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone"),
    deliveryAddress: jsonb("delivery_address").$type<DeliveryAddressSnapshot>().notNull(),
    customerNote: text("customer_note"),
    subtotal: numeric("subtotal", { precision: 12, scale: 2 }).notNull(),
    deliveryFee: numeric("delivery_fee", { precision: 10, scale: 2 }).notNull(),
    total: numeric("total", { precision: 12, scale: 2 }).notNull(),
    estimatedDeliveryMinutes: integer("estimated_delivery_minutes").notNull(),
    cancellationReason: text("cancellation_reason"),
    statusUpdatedAt: timestamp("status_updated_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("orders_id_tenant_uq").on(t.id, t.tenantId),
    unique("orders_id_tenant_store_uq").on(t.id, t.tenantId, t.storeId),
    uniqueIndex("orders_store_number_uq").on(t.storeId, t.publicNumber),
    uniqueIndex("orders_checkout_store_uq").on(t.customerUserId, t.checkoutKey, t.storeId),
    foreignKey({
      name: "orders_store_tenant_fk",
      columns: [t.storeId, t.tenantId],
      foreignColumns: [stores.id, stores.tenantId],
    }).onDelete("restrict"),
    foreignKey({
      name: "orders_customer_user_fk",
      columns: [t.customerId, t.customerUserId],
      foreignColumns: [customers.id, customers.userId],
    }).onDelete("restrict"),
    check("orders_subtotal_ck", sql`${t.subtotal} >= 0`),
    check("orders_delivery_fee_ck", sql`${t.deliveryFee} >= 0`),
    check("orders_total_ck", sql`${t.total} = ${t.subtotal} + ${t.deliveryFee}`),
    check("orders_estimated_minutes_ck", sql`${t.estimatedDeliveryMinutes} BETWEEN 1 AND 999`),
    check("orders_cancel_reason_ck", sql`${t.status} <> 'cancelled' OR length(btrim(${t.cancellationReason})) BETWEEN 5 AND 500`),
    index("orders_tenant_status_created_idx").on(t.tenantId, t.status, t.createdAt),
    index("orders_customer_created_idx").on(t.customerUserId, t.createdAt),
    pgPolicy("orders_tenant_read", {
      for: "select",
      using: sql`app_is_platform()
        OR (tenant_id = app_current_tenant() AND ${isNotCourierUser})
        OR EXISTS (
          SELECT 1 FROM delivery_jobs j
          INNER JOIN couriers c ON c.id = j.courier_id
          WHERE j.order_id = ${t.id} AND j.tenant_id = ${t.tenantId}
            AND c.user_id = app_current_user()
        )`,
    }),
    pgPolicy("orders_customer_read", {
      for: "select",
      using: sql`customer_user_id = app_current_user()`,
    }),
    pgPolicy("orders_customer_create", {
      for: "insert",
      withCheck: sql`customer_user_id = app_current_user()
        AND status = 'received'
        AND payment_status = 'pending'
        AND EXISTS (
          SELECT 1 FROM customers c
          WHERE c.id = ${t.customerId} AND c.user_id = ${t.customerUserId}
        )
        AND EXISTS (
          SELECT 1 FROM stores s
          INNER JOIN ${tenants} tn ON tn.id = s.tenant_id
          WHERE s.id = ${t.storeId} AND s.tenant_id = ${t.tenantId}
            AND s.status = 'approved' AND tn.status = 'active'
        )`,
    }),
    pgPolicy("orders_tenant_update", {
      for: "update",
      using: sql`app_is_platform() OR (tenant_id = app_current_tenant() AND ${isNotCourierUser})`,
      withCheck: sql`app_is_platform() OR (tenant_id = app_current_tenant() AND ${isNotCourierUser})`,
    }),
    pgPolicy("orders_assigned_courier_update", {
      for: "update",
      using: sql`status IN ('awaiting_courier', 'picked_up', 'in_transit') AND EXISTS (
        SELECT 1 FROM delivery_jobs j
        INNER JOIN couriers c ON c.id = j.courier_id
        WHERE j.order_id = ${t.id} AND j.tenant_id = ${t.tenantId}
          AND j.store_id = ${t.storeId} AND j.status IN ('accepted', 'picked_up', 'in_transit')
          AND c.user_id = app_current_user()
      )`,
      withCheck: sql`status IN ('picked_up', 'in_transit', 'delivered') AND EXISTS (
        SELECT 1 FROM delivery_jobs j
        INNER JOIN couriers c ON c.id = j.courier_id
        WHERE j.order_id = ${t.id} AND j.tenant_id = ${t.tenantId}
          AND j.store_id = ${t.storeId} AND j.status IN ('accepted', 'picked_up', 'in_transit')
          AND c.user_id = app_current_user()
      )`,
    }),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id").notNull(),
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
      name: "order_items_order_tenant_fk",
      columns: [t.orderId, t.tenantId],
      foreignColumns: [orders.id, orders.tenantId],
    }).onDelete("cascade"),
    foreignKey({
      name: "order_items_product_store_fk",
      columns: [t.productId, t.tenantId, t.storeId],
      foreignColumns: [products.id, products.tenantId, products.storeId],
    }).onDelete("restrict"),
    check("order_items_quantity_ck", sql`${t.quantity} BETWEEN 1 AND 50`),
    check("order_items_unit_price_ck", sql`${t.unitPrice} >= 0`),
    check("order_items_line_total_ck", sql`${t.lineTotal} = ${t.unitPrice} * ${t.quantity}`),
    index("order_items_order_idx").on(t.orderId),
    pgPolicy("order_items_order_visibility", {
      for: "all",
      using: sql`EXISTS (
        SELECT 1 FROM orders o
        WHERE o.id = ${t.orderId} AND o.tenant_id = ${t.tenantId}
          AND (app_is_platform()
            OR (o.tenant_id = app_current_tenant() AND ${isNotCourierUser})
            OR o.customer_user_id = app_current_user()
            OR EXISTS (
              SELECT 1 FROM delivery_jobs j
              INNER JOIN couriers c ON c.id = j.courier_id
              WHERE j.order_id = o.id AND j.tenant_id = o.tenant_id
                AND c.user_id = app_current_user()
            ))
      )`,
      withCheck: sql`EXISTS (
        SELECT 1 FROM orders o
        WHERE o.id = ${t.orderId} AND o.tenant_id = ${t.tenantId}
          AND (app_is_platform()
            OR (o.tenant_id = app_current_tenant() AND ${isNotCourierUser})
            OR o.customer_user_id = app_current_user())
      )`,
    }),
  ],
);

export const orderStatusHistory = pgTable(
  "order_status_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id").notNull(),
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
      name: "order_status_history_order_tenant_fk",
      columns: [t.orderId, t.tenantId],
      foreignColumns: [orders.id, orders.tenantId],
    }).onDelete("cascade"),
    foreignKey({
      name: "order_status_history_store_tenant_fk",
      columns: [t.storeId, t.tenantId],
      foreignColumns: [stores.id, stores.tenantId],
    }).onDelete("restrict"),
    check("order_status_history_cancel_reason_ck", sql`${t.toStatus} <> 'cancelled' OR length(btrim(${t.reason})) BETWEEN 5 AND 500`),
    index("order_status_history_order_idx").on(t.orderId, t.createdAt),
    pgPolicy("order_status_history_visibility", {
      for: "all",
      using: sql`EXISTS (
        SELECT 1 FROM orders o
        WHERE o.id = ${t.orderId} AND o.tenant_id = ${t.tenantId}
          AND (app_is_platform()
            OR (o.tenant_id = app_current_tenant() AND ${isNotCourierUser})
            OR o.customer_user_id = app_current_user()
            OR EXISTS (
              SELECT 1 FROM delivery_jobs j
              INNER JOIN couriers c ON c.id = j.courier_id
              WHERE j.order_id = o.id AND j.tenant_id = o.tenant_id
                AND c.user_id = app_current_user()
            ))
      )`,
      withCheck: sql`EXISTS (
        SELECT 1 FROM orders o
        WHERE o.id = ${t.orderId} AND o.tenant_id = ${t.tenantId}
          AND (app_is_platform()
            OR (o.tenant_id = app_current_tenant() AND ${isNotCourierUser})
            OR o.customer_user_id = app_current_user()
            OR EXISTS (
              SELECT 1 FROM delivery_jobs j
              INNER JOIN couriers c ON c.id = j.courier_id
              WHERE j.order_id = o.id AND j.tenant_id = o.tenant_id
                AND c.user_id = app_current_user()
            ))
      )`,
    }),
  ],
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    storeId: uuid("store_id").notNull(),
    orderId: uuid("order_id").notNull(),
    recipientUserId: uuid("recipient_user_id"),
    title: text("title").notNull(),
    body: text("body").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "notifications_order_tenant_fk",
      columns: [t.orderId, t.tenantId],
      foreignColumns: [orders.id, orders.tenantId],
    }).onDelete("cascade"),
    foreignKey({
      name: "notifications_store_tenant_fk",
      columns: [t.storeId, t.tenantId],
      foreignColumns: [stores.id, stores.tenantId],
    }).onDelete("restrict"),
    index("notifications_tenant_created_idx").on(t.tenantId, t.createdAt),
    index("notifications_recipient_created_idx").on(t.recipientUserId, t.createdAt),
    pgPolicy("notifications_read_write", {
      for: "all",
      using: sql`app_is_platform() OR (tenant_id = app_current_tenant() AND ${isNotCourierUser})
        OR recipient_user_id = app_current_user()
        OR EXISTS (
          SELECT 1 FROM delivery_jobs j
          INNER JOIN couriers c ON c.id = j.courier_id
          WHERE j.order_id = ${t.orderId} AND j.tenant_id = ${t.tenantId}
            AND c.user_id = app_current_user()
        )`,
      withCheck: sql`app_is_platform()
        OR (tenant_id = app_current_tenant() AND ${isNotCourierUser})
        OR EXISTS (
          SELECT 1 FROM orders o
          WHERE o.id = ${t.orderId} AND o.tenant_id = ${t.tenantId}
            AND (
              o.customer_user_id = app_current_user()
              OR EXISTS (
                SELECT 1 FROM delivery_jobs j
                INNER JOIN couriers c ON c.id = j.courier_id
                WHERE j.order_id = o.id AND j.tenant_id = o.tenant_id
                  AND c.user_id = app_current_user()
              )
            )
        )`,
    }),
  ],
);
