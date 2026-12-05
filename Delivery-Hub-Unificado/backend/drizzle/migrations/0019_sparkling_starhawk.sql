CREATE TYPE "public"."payment_provider" AS ENUM('none', 'pix_direct', 'manual', 'card_acquirer');--> statement-breakpoint
CREATE TYPE "public"."payment_transaction_status" AS ENUM('pending', 'paid', 'failed', 'refunded', 'cancelled');--> statement-breakpoint
CREATE TABLE "payment_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"order_id" uuid,
	"pos_sale_id" uuid,
	"provider" "payment_provider" NOT NULL,
	"status" "payment_transaction_status" DEFAULT 'pending' NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"external_reference" text,
	"webhook_event_id" text,
	"reconciled_at" timestamp with time zone,
	"reconciled_by_user_id" uuid,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_transactions_id_tenant_store_uq" UNIQUE("id","tenant_id","store_id"),
	CONSTRAINT "payment_transactions_amount_ck" CHECK ("payment_transactions"."amount" >= 0),
	CONSTRAINT "payment_transactions_target_ck" CHECK (("payment_transactions"."order_id" IS NOT NULL) <> ("payment_transactions"."pos_sale_id" IS NOT NULL)),
	CONSTRAINT "payment_transactions_reconciliation_ck" CHECK ((
      "payment_transactions"."status" = 'paid' AND "payment_transactions"."reconciled_at" IS NOT NULL
    ) OR (
      "payment_transactions"."status" <> 'paid' AND "payment_transactions"."reconciled_at" IS NULL
    ))
);
--> statement-breakpoint
ALTER TABLE "payment_transactions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "store_payment_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"provider" "payment_provider" DEFAULT 'none' NOT NULL,
	"pix_key" text,
	"pix_key_type" text,
	"webhook_secret_hash" text,
	"external_account_reference" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "store_payment_settings_pix_ck" CHECK ((
      "store_payment_settings"."provider" = 'pix_direct' AND "store_payment_settings"."pix_key" IS NOT NULL
      AND length(btrim("store_payment_settings"."pix_key")) BETWEEN 3 AND 200
      AND "store_payment_settings"."pix_key_type" IS NOT NULL
    ) OR ("store_payment_settings"."provider" <> 'pix_direct'))
);
--> statement-breakpoint
ALTER TABLE "store_payment_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_store_tenant_fk" FOREIGN KEY ("store_id","tenant_id") REFERENCES "public"."stores"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_order_tenant_store_fk" FOREIGN KEY ("order_id","tenant_id","store_id") REFERENCES "public"."orders"("id","tenant_id","store_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_pos_tenant_store_fk" FOREIGN KEY ("pos_sale_id","tenant_id","store_id") REFERENCES "public"."pos_sales"("id","tenant_id","store_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_payment_settings" ADD CONSTRAINT "store_payment_settings_store_tenant_fk" FOREIGN KEY ("store_id","tenant_id") REFERENCES "public"."stores"("id","tenant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payment_transactions_webhook_event_uq" ON "payment_transactions" USING btree ("tenant_id","store_id","webhook_event_id") WHERE "payment_transactions"."webhook_event_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "payment_transactions_order_uq" ON "payment_transactions" USING btree ("order_id") WHERE "payment_transactions"."order_id" IS NOT NULL AND "payment_transactions"."status" <> 'cancelled';--> statement-breakpoint
CREATE INDEX "payment_transactions_store_status_created_idx" ON "payment_transactions" USING btree ("store_id","status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "store_payment_settings_store_uq" ON "store_payment_settings" USING btree ("store_id");--> statement-breakpoint
CREATE POLICY "payment_transactions_tenant_isolation" ON "payment_transactions" AS PERMISSIVE FOR ALL TO public USING (app_is_platform() OR tenant_id = app_current_tenant()) WITH CHECK (app_is_platform() OR tenant_id = app_current_tenant());--> statement-breakpoint
CREATE POLICY "store_payment_settings_tenant_isolation" ON "store_payment_settings" AS PERMISSIVE FOR ALL TO public USING (app_is_platform() OR tenant_id = app_current_tenant()) WITH CHECK (app_is_platform() OR tenant_id = app_current_tenant());