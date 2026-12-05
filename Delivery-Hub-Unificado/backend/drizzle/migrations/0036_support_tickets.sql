CREATE TYPE "public"."support_requester_type" AS ENUM('customer', 'courier', 'store');--> statement-breakpoint
CREATE TYPE "public"."support_ticket_status" AS ENUM('open', 'in_progress', 'resolved');--> statement-breakpoint
CREATE TABLE "support_tickets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid,
	"requester_user_id" uuid NOT NULL,
	"requester_type" "support_requester_type" NOT NULL,
	"subject" text NOT NULL,
	"message" text NOT NULL,
	"status" "support_ticket_status" DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "support_tickets_subject_ck" CHECK (length(btrim("support_tickets"."subject")) BETWEEN 3 AND 120),
	CONSTRAINT "support_tickets_message_ck" CHECK (length(btrim("support_tickets"."message")) BETWEEN 5 AND 2000)
);
--> statement-breakpoint
ALTER TABLE "support_tickets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_requester_user_id_users_id_fk" FOREIGN KEY ("requester_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "support_tickets_status_created_idx" ON "support_tickets" USING btree ("status","created_at");--> statement-breakpoint
CREATE POLICY "support_tickets_requester_read" ON "support_tickets" AS PERMISSIVE FOR SELECT TO public USING (app_is_platform() OR "support_tickets"."requester_user_id" = app_current_user());--> statement-breakpoint
CREATE POLICY "support_tickets_requester_insert" ON "support_tickets" AS PERMISSIVE FOR INSERT TO public WITH CHECK ("support_tickets"."requester_user_id" = app_current_user() AND "support_tickets"."status" = 'open');--> statement-breakpoint
CREATE POLICY "support_tickets_platform_update" ON "support_tickets" AS PERMISSIVE FOR UPDATE TO public USING (app_is_platform()) WITH CHECK (app_is_platform());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "support_tickets" TO deliveryhub_app;
