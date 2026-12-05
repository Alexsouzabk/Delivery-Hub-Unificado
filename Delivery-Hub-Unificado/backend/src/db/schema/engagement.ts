import { sql } from "drizzle-orm";
import {
  boolean, check, foreignKey, index, integer, numeric, pgEnum, pgPolicy, pgTable, text, timestamp, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { orders } from "./orders";
import { stores } from "./platform";

const isNotCourierUser = sql`NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
)`;

/** Avaliação pública de um pedido entregue; uma por pedido. O nome do cliente é um snapshot exibível. */
export const storeReviews = pgTable(
  "store_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    storeId: uuid("store_id").notNull(),
    orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
    customerUserId: uuid("customer_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    customerName: text("customer_name").notNull(),
    itemsSummary: text("items_summary").notNull().default(""),
    rating: integer("rating").notNull(),
    comment: text("comment").notNull().default(""),
    reply: text("reply"),
    repliedAt: timestamp("replied_at", { withTimezone: true }),
    repliedByUserId: uuid("replied_by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({ columns: [t.storeId, t.tenantId], foreignColumns: [stores.id, stores.tenantId], name: "store_reviews_store_tenant_fk" }).onDelete("cascade"),
    uniqueIndex("store_reviews_order_uq").on(t.orderId),
    index("store_reviews_store_created_idx").on(t.storeId, t.createdAt),
    check("store_reviews_rating_ck", sql`${t.rating} BETWEEN 1 AND 5`),
    check("store_reviews_comment_ck", sql`length(${t.comment}) <= 1000`),
    check("store_reviews_reply_ck", sql`${t.reply} IS NULL OR length(btrim(${t.reply})) BETWEEN 1 AND 1000`),
    pgPolicy("store_reviews_public_read", { for: "select", using: sql`true` }),
    pgPolicy("store_reviews_customer_insert", {
      for: "insert",
      withCheck: sql`customer_user_id = app_current_user() AND reply IS NULL AND EXISTS (
        SELECT 1 FROM orders o
        WHERE o.id = ${t.orderId} AND o.customer_user_id = app_current_user()
          AND o.store_id = ${t.storeId} AND o.tenant_id = ${t.tenantId} AND o.status = 'delivered'
      )`,
    }),
    pgPolicy("store_reviews_store_reply", {
      for: "update",
      using: sql`app_is_platform() OR (tenant_id = app_current_tenant() AND ${isNotCourierUser})`,
      withCheck: sql`app_is_platform() OR (tenant_id = app_current_tenant() AND ${isNotCourierUser})`,
    }),
  ],
);

export const orderMessageSender = pgEnum("order_message_sender", ["customer", "courier"]);

/** Conversa entre cliente e motoboy de um pedido em andamento. */
export const orderMessages = pgTable(
  "order_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
    senderUserId: uuid("sender_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    sender: orderMessageSender("sender").notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("order_messages_order_created_idx").on(t.orderId, t.createdAt),
    check("order_messages_body_ck", sql`length(btrim(${t.body})) BETWEEN 1 AND 300`),
    pgPolicy("order_messages_participants_read", {
      for: "select",
      using: sql`app_is_platform()
        OR EXISTS (SELECT 1 FROM orders o WHERE o.id = ${t.orderId} AND o.customer_user_id = app_current_user())
        OR EXISTS (
          SELECT 1 FROM delivery_jobs j INNER JOIN couriers c ON c.id = j.courier_id
          WHERE j.order_id = ${t.orderId} AND c.user_id = app_current_user()
            AND j.status IN ('accepted', 'picked_up', 'in_transit', 'delivered')
        )`,
    }),
    pgPolicy("order_messages_participants_insert", {
      for: "insert",
      withCheck: sql`sender_user_id = app_current_user() AND (
        (sender = 'customer' AND EXISTS (
          SELECT 1 FROM orders o WHERE o.id = ${t.orderId} AND o.customer_user_id = app_current_user()
            AND o.status IN ('awaiting_courier', 'picked_up', 'in_transit')
        ))
        OR (sender = 'courier' AND EXISTS (
          SELECT 1 FROM delivery_jobs j INNER JOIN couriers c ON c.id = j.courier_id
          WHERE j.order_id = ${t.orderId} AND c.user_id = app_current_user()
            AND j.status IN ('accepted', 'picked_up', 'in_transit')
        ))
      )`,
    }),
  ],
);

export const couponType = pgEnum("coupon_type", ["percentage", "fixed_amount", "free_delivery"]);

/** Cupom de desconto criado pela loja. */
export const storeCoupons = pgTable(
  "store_coupons",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    storeId: uuid("store_id").notNull(),
    code: text("code").notNull(),
    type: couponType("type").notNull(),
    value: numeric("value", { precision: 10, scale: 2 }).notNull().default("0"),
    minimumOrderAmount: numeric("minimum_order_amount", { precision: 10, scale: 2 }).notNull().default("0"),
    usageLimit: integer("usage_limit").notNull().default(0),
    usageCount: integer("usage_count").notNull().default(0),
    validFrom: timestamp("valid_from", { withTimezone: true }).notNull(),
    validUntil: timestamp("valid_until", { withTimezone: true }).notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({ columns: [t.storeId, t.tenantId], foreignColumns: [stores.id, stores.tenantId], name: "store_coupons_store_tenant_fk" }).onDelete("cascade"),
    uniqueIndex("store_coupons_store_code_uq").on(t.storeId, t.code),
    check("store_coupons_code_ck", sql`${t.code} ~ '^[A-Z0-9_-]{3,30}$'`),
    check("store_coupons_value_ck", sql`${t.value} >= 0 AND (${t.type} <> 'percentage' OR ${t.value} BETWEEN 1 AND 100)`),
    check("store_coupons_minimum_ck", sql`${t.minimumOrderAmount} >= 0`),
    check("store_coupons_usage_ck", sql`${t.usageLimit} >= 0 AND ${t.usageCount} >= 0`),
    check("store_coupons_period_ck", sql`${t.validUntil} > ${t.validFrom}`),
    pgPolicy("store_coupons_public_read", {
      for: "select",
      using: sql`app_is_platform() OR (tenant_id = app_current_tenant() AND ${isNotCourierUser})
        OR (is_active AND now() BETWEEN valid_from AND valid_until AND (usage_limit = 0 OR usage_count < usage_limit))`,
    }),
    pgPolicy("store_coupons_store_manage", {
      for: "all",
      using: sql`app_is_platform() OR (tenant_id = app_current_tenant() AND ${isNotCourierUser})`,
      withCheck: sql`app_is_platform() OR (tenant_id = app_current_tenant() AND ${isNotCourierUser})`,
    }),
  ],
);

export const supportTicketStatus = pgEnum("support_ticket_status", ["open", "in_progress", "resolved"]);
export const supportRequesterType = pgEnum("support_requester_type", ["customer", "courier", "store"]);

/** Chamado de suporte aberto por cliente, entregador ou loja; atendido pela plataforma. */
export const supportTickets = pgTable(
  "support_tickets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id"),
    requesterUserId: uuid("requester_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    requesterType: supportRequesterType("requester_type").notNull(),
    subject: text("subject").notNull(),
    message: text("message").notNull(),
    status: supportTicketStatus("status").notNull().default("open"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("support_tickets_status_created_idx").on(t.status, t.createdAt),
    check("support_tickets_subject_ck", sql`length(btrim(${t.subject})) BETWEEN 3 AND 120`),
    check("support_tickets_message_ck", sql`length(btrim(${t.message})) BETWEEN 5 AND 2000`),
    pgPolicy("support_tickets_requester_read", {
      for: "select",
      using: sql`app_is_platform() OR ${t.requesterUserId} = app_current_user()`,
    }),
    pgPolicy("support_tickets_requester_insert", {
      for: "insert",
      withCheck: sql`${t.requesterUserId} = app_current_user() AND ${t.status} = 'open'`,
    }),
    pgPolicy("support_tickets_platform_update", {
      for: "update",
      using: sql`app_is_platform()`,
      withCheck: sql`app_is_platform()`,
    }),
  ],
).enableRLS();
