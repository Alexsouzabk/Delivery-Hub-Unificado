import { sql } from "drizzle-orm";
import {
  check,
  date,
  foreignKey,
  index,
  integer,
  boolean,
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
import { orders } from "./orders";
import { posSales } from "./erp";
import { stores } from "./platform";

const isNotCourierUser = sql`NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
)`;

export const courierType = pgEnum("courier_type", ["own", "third_party"]);
export const courierStatus = pgEnum("courier_status", ["active", "suspended"]);
export const courierDocumentType = pgEnum("courier_document_type", ["identity", "driver_license", "vehicle"]);
export const courierDocumentStatus = pgEnum("courier_document_status", ["pending", "approved", "rejected"]);
export const deliveryJobStatus = pgEnum("delivery_job_status", [
  "offered",
  "accepted",
  "picked_up",
  "in_transit",
  "delivered",
  "declined",
  "cancelled",
]);

export const couriers = pgTable(
  "couriers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    storeId: uuid("store_id").notNull(),
    userId: uuid("user_id").notNull().unique().references(() => users.id, { onDelete: "restrict" }),
    type: courierType("type").notNull(),
    phone: text("phone").notNull(),
    status: courierStatus("status").notNull().default("active"),
    isOnline: boolean("is_online").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("couriers_id_tenant_store_uq").on(t.id, t.tenantId, t.storeId),
    foreignKey({
      name: "couriers_store_tenant_fk",
      columns: [t.storeId, t.tenantId],
      foreignColumns: [stores.id, stores.tenantId],
    }).onDelete("restrict"),
    index("couriers_store_status_online_idx").on(t.storeId, t.status, t.isOnline),
    pgPolicy("couriers_read", {
      for: "select",
      using: sql`app_is_platform() OR (tenant_id = app_current_tenant() AND ${isNotCourierUser}) OR user_id = app_current_user()`,
    }),
    pgPolicy("couriers_manager_insert", {
      for: "insert",
      withCheck: sql`tenant_id = app_current_tenant() AND ${isNotCourierUser}`,
    }),
    pgPolicy("couriers_manager_or_self_update", {
      for: "update",
      using: sql`(tenant_id = app_current_tenant() AND ${isNotCourierUser}) OR user_id = app_current_user()`,
      withCheck: sql`(tenant_id = app_current_tenant() AND ${isNotCourierUser}) OR user_id = app_current_user()`,
    }),
  ],
);

export const courierDocuments = pgTable(
  "courier_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courierId: uuid("courier_id").notNull(),
    tenantId: uuid("tenant_id").notNull(),
    storeId: uuid("store_id").notNull(),
    documentType: courierDocumentType("document_type").notNull(),
    documentReference: text("document_reference").notNull(),
    expiresAt: date("expires_at"),
    status: courierDocumentStatus("status").notNull().default("pending"),
    reviewNote: text("review_note"),
    submittedByUserId: uuid("submitted_by_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    reviewedByUserId: uuid("reviewed_by_user_id").references(() => users.id, { onDelete: "restrict" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("courier_documents_courier_type_uq").on(t.courierId, t.documentType),
    foreignKey({
      name: "courier_documents_courier_tenant_store_fk",
      columns: [t.courierId, t.tenantId, t.storeId],
      foreignColumns: [couriers.id, couriers.tenantId, couriers.storeId],
    }).onDelete("cascade"),
    check("courier_documents_reference_ck", sql`length(btrim(${t.documentReference})) BETWEEN 2 AND 200`),
    check("courier_documents_review_ck", sql`(
      ${t.status} = 'pending' AND ${t.reviewedAt} IS NULL AND ${t.reviewedByUserId} IS NULL
    ) OR (
      ${t.status} <> 'pending' AND ${t.reviewedAt} IS NOT NULL AND ${t.reviewedByUserId} IS NOT NULL
    )`),
    index("courier_documents_courier_status_idx").on(t.courierId, t.status),
    pgPolicy("courier_documents_self_or_store", {
      for: "all",
      using: sql`app_is_platform() OR (tenant_id = app_current_tenant() AND ${isNotCourierUser}) OR EXISTS (
        SELECT 1 FROM couriers c WHERE c.id = ${t.courierId} AND c.user_id = app_current_user()
      )`,
      withCheck: sql`app_is_platform()
        OR (tenant_id = app_current_tenant() AND ${isNotCourierUser})
        OR (status = 'pending' AND reviewed_at IS NULL AND reviewed_by_user_id IS NULL AND EXISTS (
          SELECT 1 FROM couriers c WHERE c.id = ${t.courierId}
            AND c.tenant_id = ${t.tenantId} AND c.store_id = ${t.storeId}
            AND c.user_id = app_current_user()
        ))`,
    }),
  ],
);

export const deliveryJobs = pgTable(
  "delivery_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    storeId: uuid("store_id").notNull(),
    courierId: uuid("courier_id").notNull(),
    orderId: uuid("order_id"),
    posSaleId: uuid("pos_sale_id"),
    status: deliveryJobStatus("status").notNull().default("offered"),
    earningAmount: numeric("earning_amount", { precision: 10, scale: 2 }).notNull(),
    confirmationCodeHash: text("confirmation_code_hash"),
    confirmationCodeAttempts: integer("confirmation_code_attempts").notNull().default(0),
    confirmationCodeLockedAt: timestamp("confirmation_code_locked_at", { withTimezone: true }),
    recipientName: text("recipient_name"),
    assignedByUserId: uuid("assigned_by_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    pickedUpAt: timestamp("picked_up_at", { withTimezone: true }),
    inTransitAt: timestamp("in_transit_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    declinedAt: timestamp("declined_at", { withTimezone: true }),
  },
  (t) => [
    unique("delivery_jobs_id_tenant_store_uq").on(t.id, t.tenantId, t.storeId),
    foreignKey({
      name: "delivery_jobs_courier_tenant_store_fk",
      columns: [t.courierId, t.tenantId, t.storeId],
      foreignColumns: [couriers.id, couriers.tenantId, couriers.storeId],
    }).onDelete("restrict"),
    foreignKey({
      name: "delivery_jobs_order_tenant_store_fk",
      columns: [t.orderId, t.tenantId, t.storeId],
      foreignColumns: [orders.id, orders.tenantId, orders.storeId],
    }).onDelete("restrict"),
    foreignKey({
      name: "delivery_jobs_pos_sale_tenant_store_fk",
      columns: [t.posSaleId, t.tenantId, t.storeId],
      foreignColumns: [posSales.id, posSales.tenantId, posSales.storeId],
    }).onDelete("restrict"),
    check("delivery_jobs_target_ck", sql`(${t.orderId} IS NOT NULL) <> (${t.posSaleId} IS NOT NULL)`),
    check("delivery_jobs_earning_ck", sql`${t.earningAmount} >= 0`),
    check("delivery_jobs_code_attempts_ck", sql`${t.confirmationCodeAttempts} BETWEEN 0 AND 5`),
    check("delivery_jobs_code_after_pickup_ck", sql`${t.status} NOT IN ('picked_up', 'in_transit', 'delivered') OR ${t.confirmationCodeHash} IS NOT NULL`),
    check("delivery_jobs_accepted_at_ck", sql`${t.status} NOT IN ('accepted', 'picked_up', 'in_transit', 'delivered') OR ${t.acceptedAt} IS NOT NULL`),
    check("delivery_jobs_picked_up_at_ck", sql`${t.status} NOT IN ('picked_up', 'in_transit', 'delivered') OR ${t.pickedUpAt} IS NOT NULL`),
    check("delivery_jobs_in_transit_at_ck", sql`${t.status} NOT IN ('in_transit', 'delivered') OR ${t.inTransitAt} IS NOT NULL`),
    check("delivery_jobs_delivery_proof_ck", sql`${t.status} <> 'delivered' OR (
      ${t.deliveredAt} IS NOT NULL AND ${t.recipientName} IS NOT NULL
      AND length(btrim(${t.recipientName})) BETWEEN 2 AND 120
    )`),
    uniqueIndex("delivery_jobs_order_active_uq").on(t.orderId).where(sql`${t.orderId} IS NOT NULL AND ${t.status} NOT IN ('declined', 'cancelled')`),
    uniqueIndex("delivery_jobs_pos_sale_active_uq").on(t.posSaleId).where(sql`${t.posSaleId} IS NOT NULL AND ${t.status} NOT IN ('declined', 'cancelled')`),
    uniqueIndex("delivery_jobs_courier_active_uq").on(t.courierId).where(sql`${t.status} IN ('offered', 'accepted', 'picked_up', 'in_transit')`),
    index("delivery_jobs_courier_status_created_idx").on(t.courierId, t.status, t.createdAt),
    index("delivery_jobs_store_status_created_idx").on(t.storeId, t.status, t.createdAt),
    pgPolicy("delivery_jobs_tenant_or_assigned_courier", {
      for: "all",
      using: sql`app_is_platform() OR (tenant_id = app_current_tenant() AND ${isNotCourierUser}) OR EXISTS (
        SELECT 1 FROM couriers c WHERE c.id = ${t.courierId} AND c.user_id = app_current_user()
      )`,
      withCheck: sql`app_is_platform() OR (tenant_id = app_current_tenant() AND ${isNotCourierUser})`,
    }),
    pgPolicy("delivery_jobs_assigned_courier_update", {
      for: "update",
      using: sql`EXISTS (
        SELECT 1 FROM couriers c WHERE c.id = ${t.courierId} AND c.user_id = app_current_user()
      )`,
      withCheck: sql`EXISTS (
        SELECT 1 FROM couriers c WHERE c.id = ${t.courierId} AND c.user_id = app_current_user()
      )`,
    }),
  ],
);

export const deliveryJobHistory = pgTable(
  "delivery_job_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jobId: uuid("job_id").notNull(),
    tenantId: uuid("tenant_id").notNull(),
    storeId: uuid("store_id").notNull(),
    fromStatus: deliveryJobStatus("from_status"),
    toStatus: deliveryJobStatus("to_status").notNull(),
    changedByUserId: uuid("changed_by_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "delivery_job_history_job_tenant_store_fk",
      columns: [t.jobId, t.tenantId, t.storeId],
      foreignColumns: [deliveryJobs.id, deliveryJobs.tenantId, deliveryJobs.storeId],
    }).onDelete("cascade"),
    index("delivery_job_history_job_created_idx").on(t.jobId, t.createdAt),
    pgPolicy("delivery_job_history_access", {
      for: "all",
      using: sql`EXISTS (
        SELECT 1 FROM delivery_jobs j WHERE j.id = ${t.jobId} AND j.tenant_id = ${t.tenantId}
          AND j.store_id = ${t.storeId} AND (
            app_is_platform()
            OR (j.tenant_id = app_current_tenant() AND ${isNotCourierUser})
            OR EXISTS (
            SELECT 1 FROM couriers c WHERE c.id = j.courier_id AND c.user_id = app_current_user()
          ))
      )`,
      withCheck: sql`EXISTS (
        SELECT 1 FROM delivery_jobs j WHERE j.id = ${t.jobId} AND j.tenant_id = ${t.tenantId}
          AND j.store_id = ${t.storeId} AND (
            app_is_platform()
            OR (j.tenant_id = app_current_tenant() AND ${isNotCourierUser})
            OR EXISTS (
            SELECT 1 FROM couriers c WHERE c.id = j.courier_id AND c.user_id = app_current_user()
          ))
      )`,
    }),
  ],
);
