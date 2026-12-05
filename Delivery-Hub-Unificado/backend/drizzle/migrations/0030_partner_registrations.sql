CREATE TYPE "public"."partner_registration_kind" AS ENUM('courier', 'business');--> statement-breakpoint
CREATE TYPE "public"."partner_registration_status" AS ENUM('pending', 'contacted', 'rejected');--> statement-breakpoint
CREATE TABLE "partner_registration_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "partner_registration_kind" NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text NOT NULL,
	"city" text NOT NULL,
	"business_name" text,
	"vehicle" text,
	"status" "partner_registration_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "partner_registration_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "partner_registration_requests_status_created_idx" ON "partner_registration_requests" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "partner_registration_requests_pending_email_uq" ON "partner_registration_requests" USING btree ("kind","email") WHERE "partner_registration_requests"."status" = 'pending';--> statement-breakpoint
CREATE POLICY "partner_registration_requests_public_insert" ON "partner_registration_requests" AS PERMISSIVE FOR INSERT TO public WITH CHECK (COALESCE(current_setting('app.scope', true), '') = 'anonymous' AND "partner_registration_requests"."status" = 'pending');--> statement-breakpoint
CREATE POLICY "partner_registration_requests_platform_access" ON "partner_registration_requests" AS PERMISSIVE FOR ALL TO public USING (app_is_platform()) WITH CHECK (app_is_platform());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "partner_registration_requests" TO deliveryhub_app;