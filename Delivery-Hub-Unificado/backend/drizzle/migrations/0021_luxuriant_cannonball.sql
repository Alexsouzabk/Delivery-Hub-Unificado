CREATE TYPE "public"."platform_charge_status" AS ENUM('pending', 'paid', 'overdue', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."platform_charge_type" AS ENUM('monthly_fee', 'commission', 'manual');--> statement-breakpoint
CREATE TYPE "public"."subscription_status" AS ENUM('trial', 'active', 'past_due', 'cancelled', 'suspended');--> statement-breakpoint
CREATE TABLE "platform_charges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"subscription_id" uuid NOT NULL,
	"type" "platform_charge_type" NOT NULL,
	"status" "platform_charge_status" DEFAULT 'pending' NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"gross_amount" numeric(12, 2),
	"commission_percent_snapshot" numeric(5, 2),
	"due_date" date NOT NULL,
	"paid_at" timestamp with time zone,
	"paid_by_user_id" uuid,
	"external_reference" text,
	"description" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "platform_charges_subscription_type_period_uq" UNIQUE("subscription_id","type","due_date"),
	CONSTRAINT "platform_charges_amount_ck" CHECK ("platform_charges"."amount" >= 0),
	CONSTRAINT "platform_charges_paid_ck" CHECK ((
      "platform_charges"."status" = 'paid' AND "platform_charges"."paid_at" IS NOT NULL AND "platform_charges"."paid_by_user_id" IS NOT NULL
    ) OR (
      "platform_charges"."status" <> 'paid' AND "platform_charges"."paid_at" IS NULL AND "platform_charges"."paid_by_user_id" IS NULL
    ))
);
--> statement-breakpoint
ALTER TABLE "platform_charges" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "subscription_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"monthly_fee" numeric(12, 2) DEFAULT '0' NOT NULL,
	"commission_percent" numeric(5, 2) DEFAULT '0' NOT NULL,
	"trial_days" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscription_plans_fee_ck" CHECK ("subscription_plans"."monthly_fee" >= 0),
	CONSTRAINT "subscription_plans_commission_ck" CHECK ("subscription_plans"."commission_percent" BETWEEN 0 AND 100),
	CONSTRAINT "subscription_plans_trial_ck" CHECK ("subscription_plans"."trial_days" BETWEEN 0 AND 365)
);
--> statement-breakpoint
ALTER TABLE "subscription_plans" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "tenant_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"plan_id" uuid NOT NULL,
	"status" "subscription_status" DEFAULT 'trial' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"trial_ends_at" timestamp with time zone,
	"current_period_start" date NOT NULL,
	"current_period_end" date NOT NULL,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tenant_subscriptions_period_ck" CHECK ("tenant_subscriptions"."current_period_end" > "tenant_subscriptions"."current_period_start")
);
--> statement-breakpoint
ALTER TABLE "tenant_subscriptions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "platform_charges" ADD CONSTRAINT "platform_charges_paid_by_user_id_users_id_fk" FOREIGN KEY ("paid_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_charges" ADD CONSTRAINT "platform_charges_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_charges" ADD CONSTRAINT "platform_charges_subscription_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."tenant_subscriptions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_subscriptions" ADD CONSTRAINT "tenant_subscriptions_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_subscriptions" ADD CONSTRAINT "tenant_subscriptions_plan_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."subscription_plans"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "platform_charges_status_due_idx" ON "platform_charges" USING btree ("status","due_date");--> statement-breakpoint
CREATE UNIQUE INDEX "subscription_plans_slug_uq" ON "subscription_plans" USING btree (lower("slug"));--> statement-breakpoint
CREATE UNIQUE INDEX "tenant_subscriptions_tenant_uq" ON "tenant_subscriptions" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "tenant_subscriptions_status_period_idx" ON "tenant_subscriptions" USING btree ("status","current_period_end");--> statement-breakpoint
CREATE POLICY "platform_charges_platform_manage" ON "platform_charges" AS PERMISSIVE FOR ALL TO public USING (app_is_platform()) WITH CHECK (app_is_platform());--> statement-breakpoint
CREATE POLICY "subscription_plans_platform_manage" ON "subscription_plans" AS PERMISSIVE FOR ALL TO public USING (app_is_platform()) WITH CHECK (app_is_platform());--> statement-breakpoint
CREATE POLICY "tenant_subscriptions_platform_read" ON "tenant_subscriptions" AS PERMISSIVE FOR ALL TO public USING (app_is_platform()) WITH CHECK (app_is_platform());