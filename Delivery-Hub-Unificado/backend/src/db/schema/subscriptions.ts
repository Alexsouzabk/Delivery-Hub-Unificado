import { sql } from "drizzle-orm";
import {
  boolean,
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
import { tenants } from "./platform";
import { users } from "./auth";

export const subscriptionStatus = pgEnum("subscription_status", ["trial", "active", "past_due", "cancelled", "suspended"]);
export const platformChargeType = pgEnum("platform_charge_type", ["monthly_fee", "commission", "manual"]);
export const platformChargeStatus = pgEnum("platform_charge_status", ["pending", "paid", "overdue", "cancelled"]);

export const subscriptionPlans = pgTable(
  "subscription_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    description: text("description").notNull().default(""),
    monthlyFee: numeric("monthly_fee", { precision: 12, scale: 2 }).notNull().default("0"),
    commissionPercent: numeric("commission_percent", { precision: 5, scale: 2 }).notNull().default("0"),
    deliveryFeePercent: numeric("delivery_fee_percent", { precision: 5, scale: 2 }).notNull().default("0"),
    usesPlatformCouriers: boolean("uses_platform_couriers").notNull().default(false),
    trialDays: integer("trial_days").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("subscription_plans_slug_uq").on(sql`lower(${t.slug})`),
    check("subscription_plans_fee_ck", sql`${t.monthlyFee} >= 0`),
    check("subscription_plans_commission_ck", sql`${t.commissionPercent} BETWEEN 0 AND 100`),
    check("subscription_plans_delivery_fee_percent_ck", sql`${t.deliveryFeePercent} BETWEEN 0 AND 100`),
    check("subscription_plans_trial_ck", sql`${t.trialDays} BETWEEN 0 AND 365`),
    pgPolicy("subscription_plans_platform_manage", {
      for: "all",
      using: sql`app_is_platform()`,
      withCheck: sql`app_is_platform()`,
    }),
  ],
);

export const tenantSubscriptions = pgTable(
  "tenant_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    planId: uuid("plan_id").notNull(),
    status: subscriptionStatus("status").notNull().default("trial"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
    currentPeriodStart: date("current_period_start").notNull(),
    currentPeriodEnd: date("current_period_end").notNull(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "tenant_subscriptions_tenant_fk",
      columns: [t.tenantId],
      foreignColumns: [tenants.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "tenant_subscriptions_plan_fk",
      columns: [t.planId],
      foreignColumns: [subscriptionPlans.id],
    }).onDelete("restrict"),
    uniqueIndex("tenant_subscriptions_tenant_uq").on(t.tenantId),
    check("tenant_subscriptions_period_ck", sql`${t.currentPeriodEnd} > ${t.currentPeriodStart}`),
    index("tenant_subscriptions_status_period_idx").on(t.status, t.currentPeriodEnd),
    pgPolicy("tenant_subscriptions_platform_read", {
      for: "all",
      using: sql`app_is_platform()`,
      withCheck: sql`app_is_platform()`,
    }),
  ],
);

export const platformCharges = pgTable(
  "platform_charges",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    subscriptionId: uuid("subscription_id").notNull(),
    type: platformChargeType("type").notNull(),
    status: platformChargeStatus("status").notNull().default("pending"),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    grossAmount: numeric("gross_amount", { precision: 12, scale: 2 }),
    commissionPercentSnapshot: numeric("commission_percent_snapshot", { precision: 5, scale: 2 }),
    deliveryFeePercentSnapshot: numeric("delivery_fee_percent_snapshot", { precision: 5, scale: 2 }),
    dueDate: date("due_date").notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    paidByUserId: uuid("paid_by_user_id").references(() => users.id, { onDelete: "restrict" }),
    externalReference: text("external_reference"),
    description: text("description").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "platform_charges_tenant_fk",
      columns: [t.tenantId],
      foreignColumns: [tenants.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "platform_charges_subscription_fk",
      columns: [t.subscriptionId],
      foreignColumns: [tenantSubscriptions.id],
    }).onDelete("restrict"),
    unique("platform_charges_subscription_type_period_uq").on(t.subscriptionId, t.type, t.dueDate),
    check("platform_charges_amount_ck", sql`${t.amount} >= 0`),
    check("platform_charges_paid_ck", sql`(
      ${t.status} = 'paid' AND ${t.paidAt} IS NOT NULL AND ${t.paidByUserId} IS NOT NULL
    ) OR (
      ${t.status} <> 'paid' AND ${t.paidAt} IS NULL AND ${t.paidByUserId} IS NULL
    )`),
    index("platform_charges_status_due_idx").on(t.status, t.dueDate),
    pgPolicy("platform_charges_platform_manage", {
      for: "all",
      using: sql`app_is_platform()`,
      withCheck: sql`app_is_platform()`,
    }),
  ],
);
