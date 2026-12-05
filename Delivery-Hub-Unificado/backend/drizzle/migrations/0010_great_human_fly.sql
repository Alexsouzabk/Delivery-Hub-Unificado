CREATE TYPE "public"."cash_movement_kind" AS ENUM('sale', 'sale_reversal', 'supply', 'withdrawal', 'financial_income', 'financial_expense');--> statement-breakpoint
CREATE TYPE "public"."cash_register_status" AS ENUM('open', 'closed');--> statement-breakpoint
CREATE TYPE "public"."financial_entry_status" AS ENUM('pending', 'settled', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."financial_entry_type" AS ENUM('receivable', 'payable');--> statement-breakpoint
CREATE TYPE "public"."financial_settlement_method" AS ENUM('cash', 'manual');--> statement-breakpoint
CREATE TYPE "public"."inventory_movement_kind" AS ENUM('entry', 'exit', 'adjustment', 'loss', 'sale', 'sale_reversal');--> statement-breakpoint
CREATE TYPE "public"."pos_sale_status" AS ENUM('completed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."pos_sale_type" AS ENUM('onsite', 'pickup', 'delivery');--> statement-breakpoint
CREATE TABLE "cash_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"register_id" uuid NOT NULL,
	"sale_id" uuid,
	"financial_entry_id" uuid,
	"actor_user_id" uuid NOT NULL,
	"kind" "cash_movement_kind" NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cash_movements_amount_ck" CHECK ("cash_movements"."amount" > 0),
	CONSTRAINT "cash_movements_reference_ck" CHECK ((
      "cash_movements"."kind" IN ('sale', 'sale_reversal') AND "cash_movements"."sale_id" IS NOT NULL AND "cash_movements"."financial_entry_id" IS NULL
    ) OR (
      "cash_movements"."kind" IN ('financial_income', 'financial_expense') AND "cash_movements"."sale_id" IS NULL AND "cash_movements"."financial_entry_id" IS NOT NULL
    ) OR (
      "cash_movements"."kind" IN ('supply', 'withdrawal') AND "cash_movements"."sale_id" IS NULL AND "cash_movements"."financial_entry_id" IS NULL
    ))
);
--> statement-breakpoint
ALTER TABLE "cash_movements" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "cash_registers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"operator_user_id" uuid NOT NULL,
	"status" "cash_register_status" DEFAULT 'open' NOT NULL,
	"opening_cash" numeric(12, 2) NOT NULL,
	"closing_expected" numeric(12, 2),
	"closing_counted" numeric(12, 2),
	"closing_difference" numeric(12, 2),
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	"closed_by_user_id" uuid,
	CONSTRAINT "cash_registers_id_tenant_store_uq" UNIQUE("id","tenant_id","store_id"),
	CONSTRAINT "cash_registers_opening_cash_ck" CHECK ("cash_registers"."opening_cash" >= 0),
	CONSTRAINT "cash_registers_close_values_ck" CHECK ("cash_registers"."status" = 'open' OR (
      "cash_registers"."closed_at" IS NOT NULL AND "cash_registers"."closed_by_user_id" IS NOT NULL
      AND "cash_registers"."closing_expected" IS NOT NULL AND "cash_registers"."closing_counted" IS NOT NULL
      AND "cash_registers"."closing_difference" = "cash_registers"."closing_counted" - "cash_registers"."closing_expected"
    ))
);
--> statement-breakpoint
ALTER TABLE "cash_registers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "financial_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"entry_type" "financial_entry_type" NOT NULL,
	"status" "financial_entry_status" DEFAULT 'pending' NOT NULL,
	"title" text NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"due_date" date,
	"settled_at" timestamp with time zone,
	"settlement_method" "financial_settlement_method",
	"settled_by_user_id" uuid,
	"created_by_user_id" uuid NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "financial_entries_id_tenant_store_uq" UNIQUE("id","tenant_id","store_id"),
	CONSTRAINT "financial_entries_amount_ck" CHECK ("financial_entries"."amount" > 0),
	CONSTRAINT "financial_entries_settlement_ck" CHECK ((
      "financial_entries"."status" = 'settled' AND "financial_entries"."settled_at" IS NOT NULL
      AND "financial_entries"."settlement_method" IS NOT NULL AND "financial_entries"."settled_by_user_id" IS NOT NULL
    ) OR (
      "financial_entries"."status" <> 'settled' AND "financial_entries"."settled_at" IS NULL
      AND "financial_entries"."settlement_method" IS NULL AND "financial_entries"."settled_by_user_id" IS NULL
    ))
);
--> statement-breakpoint
ALTER TABLE "financial_entries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "inventory" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"quantity" numeric(12, 3) DEFAULT '0' NOT NULL,
	"minimum_quantity" numeric(12, 3) DEFAULT '0' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inventory_product_tenant_store_uq" UNIQUE("product_id","tenant_id","store_id"),
	CONSTRAINT "inventory_quantity_ck" CHECK ("inventory"."quantity" >= 0),
	CONSTRAINT "inventory_minimum_ck" CHECK ("inventory"."minimum_quantity" >= 0)
);
--> statement-breakpoint
ALTER TABLE "inventory" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "inventory_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"sale_id" uuid,
	"actor_user_id" uuid NOT NULL,
	"kind" "inventory_movement_kind" NOT NULL,
	"quantity_delta" numeric(12, 3) NOT NULL,
	"quantity_after" numeric(12, 3) NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inventory_movements_quantity_ck" CHECK ("inventory_movements"."quantity_after" >= 0),
	CONSTRAINT "inventory_movements_sale_reference_ck" CHECK ("inventory_movements"."kind" NOT IN ('sale', 'sale_reversal') OR "inventory_movements"."sale_id" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "inventory_movements" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "pos_sale_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sale_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"product_name" text NOT NULL,
	"unit_price" numeric(10, 2) NOT NULL,
	"quantity" integer NOT NULL,
	"line_total" numeric(12, 2) NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pos_sale_items_quantity_ck" CHECK ("pos_sale_items"."quantity" BETWEEN 1 AND 50),
	CONSTRAINT "pos_sale_items_unit_price_ck" CHECK ("pos_sale_items"."unit_price" >= 0),
	CONSTRAINT "pos_sale_items_total_ck" CHECK ("pos_sale_items"."line_total" = "pos_sale_items"."unit_price" * "pos_sale_items"."quantity")
);
--> statement-breakpoint
ALTER TABLE "pos_sale_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "pos_sale_status_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sale_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"from_status" "order_status",
	"to_status" "order_status" NOT NULL,
	"changed_by_user_id" uuid NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pos_sale_status_history_cancel_reason_ck" CHECK ("pos_sale_status_history"."to_status" <> 'cancelled' OR length(btrim("pos_sale_status_history"."reason")) BETWEEN 5 AND 500)
);
--> statement-breakpoint
ALTER TABLE "pos_sale_status_history" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "pos_sales" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"register_id" uuid NOT NULL,
	"operator_user_id" uuid NOT NULL,
	"checkout_key" uuid NOT NULL,
	"public_number" text NOT NULL,
	"sale_type" "pos_sale_type" NOT NULL,
	"status" "pos_sale_status" DEFAULT 'completed' NOT NULL,
	"kitchen_status" "order_status" DEFAULT 'received' NOT NULL,
	"customer_name" text,
	"customer_phone" text,
	"delivery_address" text,
	"notes" text,
	"subtotal" numeric(12, 2) NOT NULL,
	"discount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total" numeric(12, 2) NOT NULL,
	"cash_received" numeric(12, 2) NOT NULL,
	"change_given" numeric(12, 2) NOT NULL,
	"cancellation_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status_updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"cancelled_at" timestamp with time zone,
	CONSTRAINT "pos_sales_id_tenant_store_uq" UNIQUE("id","tenant_id","store_id"),
	CONSTRAINT "pos_sales_register_checkout_uq" UNIQUE("register_id","checkout_key"),
	CONSTRAINT "pos_sales_subtotal_ck" CHECK ("pos_sales"."subtotal" >= 0),
	CONSTRAINT "pos_sales_discount_ck" CHECK ("pos_sales"."discount" >= 0 AND "pos_sales"."discount" <= "pos_sales"."subtotal"),
	CONSTRAINT "pos_sales_total_ck" CHECK ("pos_sales"."total" = "pos_sales"."subtotal" - "pos_sales"."discount"),
	CONSTRAINT "pos_sales_cash_ck" CHECK ("pos_sales"."cash_received" >= "pos_sales"."total" AND "pos_sales"."change_given" = "pos_sales"."cash_received" - "pos_sales"."total"),
	CONSTRAINT "pos_sales_delivery_address_ck" CHECK ("pos_sales"."sale_type" <> 'delivery' OR length(btrim("pos_sales"."delivery_address")) > 0),
	CONSTRAINT "pos_sales_cancel_reason_ck" CHECK ("pos_sales"."status" <> 'cancelled' OR (
      length(btrim("pos_sales"."cancellation_reason")) BETWEEN 5 AND 500 AND "pos_sales"."cancelled_at" IS NOT NULL
    ))
);
--> statement-breakpoint
ALTER TABLE "pos_sales" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_register_tenant_store_fk" FOREIGN KEY ("register_id","tenant_id","store_id") REFERENCES "public"."cash_registers"("id","tenant_id","store_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_sale_tenant_store_fk" FOREIGN KEY ("sale_id","tenant_id","store_id") REFERENCES "public"."pos_sales"("id","tenant_id","store_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_financial_entry_fk" FOREIGN KEY ("financial_entry_id","tenant_id","store_id") REFERENCES "public"."financial_entries"("id","tenant_id","store_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_registers" ADD CONSTRAINT "cash_registers_operator_user_id_users_id_fk" FOREIGN KEY ("operator_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_registers" ADD CONSTRAINT "cash_registers_closed_by_user_id_users_id_fk" FOREIGN KEY ("closed_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_registers" ADD CONSTRAINT "cash_registers_store_tenant_fk" FOREIGN KEY ("store_id","tenant_id") REFERENCES "public"."stores"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_entries" ADD CONSTRAINT "financial_entries_settled_by_user_id_users_id_fk" FOREIGN KEY ("settled_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_entries" ADD CONSTRAINT "financial_entries_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_entries" ADD CONSTRAINT "financial_entries_store_tenant_fk" FOREIGN KEY ("store_id","tenant_id") REFERENCES "public"."stores"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_product_tenant_store_fk" FOREIGN KEY ("product_id","tenant_id","store_id") REFERENCES "public"."products"("id","tenant_id","store_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_product_tenant_store_fk" FOREIGN KEY ("product_id","tenant_id","store_id") REFERENCES "public"."inventory"("product_id","tenant_id","store_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_sale_tenant_store_fk" FOREIGN KEY ("sale_id","tenant_id","store_id") REFERENCES "public"."pos_sales"("id","tenant_id","store_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_sale_items" ADD CONSTRAINT "pos_sale_items_sale_tenant_store_fk" FOREIGN KEY ("sale_id","tenant_id","store_id") REFERENCES "public"."pos_sales"("id","tenant_id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_sale_items" ADD CONSTRAINT "pos_sale_items_product_tenant_store_fk" FOREIGN KEY ("product_id","tenant_id","store_id") REFERENCES "public"."products"("id","tenant_id","store_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_sale_status_history" ADD CONSTRAINT "pos_sale_status_history_changed_by_user_id_users_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_sale_status_history" ADD CONSTRAINT "pos_sale_status_history_sale_tenant_store_fk" FOREIGN KEY ("sale_id","tenant_id","store_id") REFERENCES "public"."pos_sales"("id","tenant_id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_sales" ADD CONSTRAINT "pos_sales_operator_user_id_users_id_fk" FOREIGN KEY ("operator_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_sales" ADD CONSTRAINT "pos_sales_store_tenant_fk" FOREIGN KEY ("store_id","tenant_id") REFERENCES "public"."stores"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_sales" ADD CONSTRAINT "pos_sales_register_tenant_store_fk" FOREIGN KEY ("register_id","tenant_id","store_id") REFERENCES "public"."cash_registers"("id","tenant_id","store_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cash_movements_sale_kind_uq" ON "cash_movements" USING btree ("sale_id","kind") WHERE "cash_movements"."sale_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "cash_movements_financial_kind_uq" ON "cash_movements" USING btree ("financial_entry_id","kind") WHERE "cash_movements"."financial_entry_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "cash_movements_register_created_idx" ON "cash_movements" USING btree ("register_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "cash_registers_operator_open_uq" ON "cash_registers" USING btree ("store_id","operator_user_id") WHERE "cash_registers"."status" = 'open';--> statement-breakpoint
CREATE INDEX "cash_registers_store_opened_idx" ON "cash_registers" USING btree ("store_id","opened_at");--> statement-breakpoint
CREATE INDEX "financial_entries_store_type_status_idx" ON "financial_entries" USING btree ("store_id","entry_type","status");--> statement-breakpoint
CREATE INDEX "financial_entries_store_due_idx" ON "financial_entries" USING btree ("store_id","due_date");--> statement-breakpoint
CREATE INDEX "inventory_store_quantity_idx" ON "inventory" USING btree ("store_id","quantity");--> statement-breakpoint
CREATE INDEX "inventory_movements_product_created_idx" ON "inventory_movements" USING btree ("product_id","created_at");--> statement-breakpoint
CREATE INDEX "inventory_movements_store_created_idx" ON "inventory_movements" USING btree ("store_id","created_at");--> statement-breakpoint
CREATE INDEX "pos_sale_items_sale_idx" ON "pos_sale_items" USING btree ("sale_id");--> statement-breakpoint
CREATE INDEX "pos_sale_status_history_sale_created_idx" ON "pos_sale_status_history" USING btree ("sale_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "pos_sales_store_number_uq" ON "pos_sales" USING btree ("store_id","public_number");--> statement-breakpoint
CREATE INDEX "pos_sales_store_created_idx" ON "pos_sales" USING btree ("store_id","created_at");--> statement-breakpoint
CREATE INDEX "pos_sales_register_created_idx" ON "pos_sales" USING btree ("register_id","created_at");--> statement-breakpoint
CREATE INDEX "pos_sales_kitchen_idx" ON "pos_sales" USING btree ("store_id","kitchen_status","created_at");--> statement-breakpoint
CREATE POLICY "cash_movements_tenant_isolation" ON "cash_movements" AS PERMISSIVE FOR ALL TO public USING (app_is_platform() OR tenant_id = app_current_tenant()) WITH CHECK (app_is_platform() OR tenant_id = app_current_tenant());--> statement-breakpoint
CREATE POLICY "cash_registers_tenant_isolation" ON "cash_registers" AS PERMISSIVE FOR ALL TO public USING (app_is_platform() OR tenant_id = app_current_tenant()) WITH CHECK (app_is_platform() OR tenant_id = app_current_tenant());--> statement-breakpoint
CREATE POLICY "financial_entries_tenant_isolation" ON "financial_entries" AS PERMISSIVE FOR ALL TO public USING (app_is_platform() OR tenant_id = app_current_tenant()) WITH CHECK (app_is_platform() OR tenant_id = app_current_tenant());--> statement-breakpoint
CREATE POLICY "inventory_tenant_isolation" ON "inventory" AS PERMISSIVE FOR ALL TO public USING (app_is_platform() OR tenant_id = app_current_tenant()) WITH CHECK (app_is_platform() OR tenant_id = app_current_tenant());--> statement-breakpoint
CREATE POLICY "inventory_movements_tenant_isolation" ON "inventory_movements" AS PERMISSIVE FOR ALL TO public USING (app_is_platform() OR tenant_id = app_current_tenant()) WITH CHECK (app_is_platform() OR tenant_id = app_current_tenant());--> statement-breakpoint
CREATE POLICY "pos_sale_items_parent_visibility" ON "pos_sale_items" AS PERMISSIVE FOR ALL TO public USING (EXISTS (
        SELECT 1 FROM pos_sales s WHERE s.id = "pos_sale_items"."sale_id" AND s.tenant_id = "pos_sale_items"."tenant_id"
          AND s.store_id = "pos_sale_items"."store_id" AND (app_is_platform() OR s.tenant_id = app_current_tenant())
      )) WITH CHECK (EXISTS (
        SELECT 1 FROM pos_sales s WHERE s.id = "pos_sale_items"."sale_id" AND s.tenant_id = "pos_sale_items"."tenant_id"
          AND s.store_id = "pos_sale_items"."store_id" AND (app_is_platform() OR s.tenant_id = app_current_tenant())
      ));--> statement-breakpoint
CREATE POLICY "pos_sale_status_history_visibility" ON "pos_sale_status_history" AS PERMISSIVE FOR ALL TO public USING (EXISTS (
        SELECT 1 FROM pos_sales s WHERE s.id = "pos_sale_status_history"."sale_id" AND s.tenant_id = "pos_sale_status_history"."tenant_id"
          AND s.store_id = "pos_sale_status_history"."store_id" AND (app_is_platform() OR s.tenant_id = app_current_tenant())
      )) WITH CHECK (EXISTS (
        SELECT 1 FROM pos_sales s WHERE s.id = "pos_sale_status_history"."sale_id" AND s.tenant_id = "pos_sale_status_history"."tenant_id"
          AND s.store_id = "pos_sale_status_history"."store_id" AND (app_is_platform() OR s.tenant_id = app_current_tenant())
      ));--> statement-breakpoint
CREATE POLICY "pos_sales_tenant_read" ON "pos_sales" AS PERMISSIVE FOR SELECT TO public USING (app_is_platform() OR tenant_id = app_current_tenant());--> statement-breakpoint
CREATE POLICY "pos_sales_tenant_insert" ON "pos_sales" AS PERMISSIVE FOR INSERT TO public WITH CHECK (tenant_id = app_current_tenant() AND status = 'completed' AND kitchen_status = 'received');--> statement-breakpoint
CREATE POLICY "pos_sales_tenant_update" ON "pos_sales" AS PERMISSIVE FOR UPDATE TO public USING (tenant_id = app_current_tenant()) WITH CHECK (tenant_id = app_current_tenant());
--> statement-breakpoint
GRANT SELECT, INSERT ON cash_registers TO deliveryhub_app;
GRANT UPDATE (status, closing_expected, closing_counted, closing_difference, closed_at, closed_by_user_id) ON cash_registers TO deliveryhub_app;
GRANT SELECT, INSERT ON pos_sales, pos_sale_items, pos_sale_status_history TO deliveryhub_app;
GRANT UPDATE (kitchen_status, status, cancellation_reason, status_updated_at, updated_at, cancelled_at) ON pos_sales TO deliveryhub_app;
GRANT SELECT, INSERT, UPDATE ON inventory TO deliveryhub_app;
GRANT SELECT, INSERT ON inventory_movements TO deliveryhub_app;
GRANT SELECT, INSERT ON cash_movements TO deliveryhub_app;
GRANT SELECT, INSERT ON financial_entries TO deliveryhub_app;
GRANT UPDATE (status, settled_at, settlement_method, settled_by_user_id, updated_at) ON financial_entries TO deliveryhub_app;