import { sql } from "drizzle-orm";
import { index, pgEnum, pgPolicy, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const partnerRegistrationKind = pgEnum("partner_registration_kind", ["courier", "business"]);
export const partnerRegistrationStatus = pgEnum("partner_registration_status", ["pending", "contacted", "rejected"]);

export const partnerRegistrationRequests = pgTable(
  "partner_registration_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: partnerRegistrationKind("kind").notNull(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    phone: text("phone").notNull(),
    city: text("city").notNull(),
    businessName: text("business_name"),
    vehicle: text("vehicle"),
    status: partnerRegistrationStatus("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("partner_registration_requests_status_created_idx").on(t.status, t.createdAt),
    uniqueIndex("partner_registration_requests_pending_email_uq")
      .on(t.kind, t.email)
      .where(sql`${t.status} = 'pending'`),
    pgPolicy("partner_registration_requests_public_insert", {
      for: "insert",
      withCheck: sql`COALESCE(current_setting('app.scope', true), '') = 'anonymous' AND ${t.status} = 'pending'`,
    }),
    pgPolicy("partner_registration_requests_platform_access", {
      for: "all",
      using: sql`app_is_platform()`,
      withCheck: sql`app_is_platform()`,
    }),
  ],
);
