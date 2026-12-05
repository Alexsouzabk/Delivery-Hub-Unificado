CREATE TYPE "public"."order_payment_status" AS ENUM('not_processed', 'pending', 'paid', 'failed', 'refunded');--> statement-breakpoint
CREATE TYPE "public"."order_status" AS ENUM('received', 'confirmed', 'preparing', 'ready', 'awaiting_courier', 'picked_up', 'in_transit', 'delivered', 'cancelled');--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"recipient_user_id" uuid,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "order_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"product_name" text NOT NULL,
	"unit_price" numeric(10, 2) NOT NULL,
	"quantity" integer NOT NULL,
	"line_total" numeric(12, 2) NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "order_items_quantity_ck" CHECK ("order_items"."quantity" BETWEEN 1 AND 50),
	CONSTRAINT "order_items_unit_price_ck" CHECK ("order_items"."unit_price" >= 0),
	CONSTRAINT "order_items_line_total_ck" CHECK ("order_items"."line_total" = "order_items"."unit_price" * "order_items"."quantity")
);
--> statement-breakpoint
ALTER TABLE "order_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "order_status_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"from_status" "order_status",
	"to_status" "order_status" NOT NULL,
	"changed_by_user_id" uuid NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "order_status_history" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"customer_user_id" uuid NOT NULL,
	"checkout_key" uuid NOT NULL,
	"public_number" text NOT NULL,
	"status" "order_status" DEFAULT 'received' NOT NULL,
	"payment_status" "order_payment_status" DEFAULT 'not_processed' NOT NULL,
	"customer_name" text NOT NULL,
	"customer_phone" text,
	"delivery_address" jsonb NOT NULL,
	"customer_note" text,
	"subtotal" numeric(12, 2) NOT NULL,
	"delivery_fee" numeric(10, 2) NOT NULL,
	"total" numeric(12, 2) NOT NULL,
	"estimated_delivery_minutes" integer NOT NULL,
	"cancellation_reason" text,
	"status_updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orders_id_tenant_uq" UNIQUE("id","tenant_id"),
	CONSTRAINT "orders_subtotal_ck" CHECK ("orders"."subtotal" >= 0),
	CONSTRAINT "orders_delivery_fee_ck" CHECK ("orders"."delivery_fee" >= 0),
	CONSTRAINT "orders_total_ck" CHECK ("orders"."total" = "orders"."subtotal" + "orders"."delivery_fee"),
	CONSTRAINT "orders_estimated_minutes_ck" CHECK ("orders"."estimated_delivery_minutes" BETWEEN 1 AND 999)
);
--> statement-breakpoint
ALTER TABLE "orders" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_id_tenant_store_uq" UNIQUE("id","tenant_id","store_id");--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_order_tenant_fk" FOREIGN KEY ("order_id","tenant_id") REFERENCES "public"."orders"("id","tenant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_store_tenant_fk" FOREIGN KEY ("store_id","tenant_id") REFERENCES "public"."stores"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_tenant_fk" FOREIGN KEY ("order_id","tenant_id") REFERENCES "public"."orders"("id","tenant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_store_fk" FOREIGN KEY ("product_id","tenant_id","store_id") REFERENCES "public"."products"("id","tenant_id","store_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_changed_by_user_id_users_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_order_tenant_fk" FOREIGN KEY ("order_id","tenant_id") REFERENCES "public"."orders"("id","tenant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_store_tenant_fk" FOREIGN KEY ("store_id","tenant_id") REFERENCES "public"."stores"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_store_tenant_fk" FOREIGN KEY ("store_id","tenant_id") REFERENCES "public"."stores"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_user_fk" FOREIGN KEY ("customer_id","customer_user_id") REFERENCES "public"."customers"("id","user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notifications_tenant_created_idx" ON "notifications" USING btree ("tenant_id","created_at");--> statement-breakpoint
CREATE INDEX "notifications_recipient_created_idx" ON "notifications" USING btree ("recipient_user_id","created_at");--> statement-breakpoint
CREATE INDEX "order_items_order_idx" ON "order_items" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "order_status_history_order_idx" ON "order_status_history" USING btree ("order_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "orders_store_number_uq" ON "orders" USING btree ("store_id","public_number");--> statement-breakpoint
CREATE UNIQUE INDEX "orders_checkout_store_uq" ON "orders" USING btree ("customer_user_id","checkout_key","store_id");--> statement-breakpoint
CREATE INDEX "orders_tenant_status_created_idx" ON "orders" USING btree ("tenant_id","status","created_at");--> statement-breakpoint
CREATE INDEX "orders_customer_created_idx" ON "orders" USING btree ("customer_user_id","created_at");--> statement-breakpoint
CREATE POLICY "notifications_read_write" ON "notifications" AS PERMISSIVE FOR ALL TO public USING (app_is_platform() OR tenant_id = app_current_tenant() OR recipient_user_id = app_current_user()) WITH CHECK (app_is_platform() OR tenant_id = app_current_tenant() OR (
        recipient_user_id = app_current_user() AND EXISTS (
          SELECT 1 FROM orders o
          WHERE o.id = "notifications"."order_id" AND o.tenant_id = "notifications"."tenant_id"
            AND o.customer_user_id = app_current_user()
        )
      ));--> statement-breakpoint
CREATE POLICY "order_items_order_visibility" ON "order_items" AS PERMISSIVE FOR ALL TO public USING (EXISTS (
        SELECT 1 FROM orders o
        WHERE o.id = "order_items"."order_id" AND o.tenant_id = "order_items"."tenant_id"
          AND (app_is_platform() OR o.tenant_id = app_current_tenant() OR o.customer_user_id = app_current_user())
      )) WITH CHECK (EXISTS (
        SELECT 1 FROM orders o
        WHERE o.id = "order_items"."order_id" AND o.tenant_id = "order_items"."tenant_id"
          AND (app_is_platform() OR o.tenant_id = app_current_tenant() OR o.customer_user_id = app_current_user())
      ));--> statement-breakpoint
CREATE POLICY "order_status_history_visibility" ON "order_status_history" AS PERMISSIVE FOR ALL TO public USING (EXISTS (
        SELECT 1 FROM orders o
        WHERE o.id = "order_status_history"."order_id" AND o.tenant_id = "order_status_history"."tenant_id"
          AND (app_is_platform() OR o.tenant_id = app_current_tenant() OR o.customer_user_id = app_current_user())
      )) WITH CHECK (EXISTS (
        SELECT 1 FROM orders o
        WHERE o.id = "order_status_history"."order_id" AND o.tenant_id = "order_status_history"."tenant_id"
          AND (app_is_platform() OR o.tenant_id = app_current_tenant() OR o.customer_user_id = app_current_user())
      ));--> statement-breakpoint
CREATE POLICY "orders_tenant_read" ON "orders" AS PERMISSIVE FOR SELECT TO public USING (app_is_platform() OR tenant_id = app_current_tenant());--> statement-breakpoint
CREATE POLICY "orders_customer_read" ON "orders" AS PERMISSIVE FOR SELECT TO public USING (customer_user_id = app_current_user());--> statement-breakpoint
CREATE POLICY "orders_customer_create" ON "orders" AS PERMISSIVE FOR INSERT TO public WITH CHECK (customer_user_id = app_current_user()
        AND status = 'received'
        AND payment_status = 'not_processed'
        AND EXISTS (
          SELECT 1 FROM customers c
          WHERE c.id = "orders"."customer_id" AND c.user_id = "orders"."customer_user_id"
        )
        AND EXISTS (
          SELECT 1 FROM stores s
          INNER JOIN "tenants" tn ON tn.id = s.tenant_id
          WHERE s.id = "orders"."store_id" AND s.tenant_id = "orders"."tenant_id"
            AND s.status = 'approved' AND tn.status = 'active'
        ));--> statement-breakpoint
CREATE POLICY "orders_tenant_update" ON "orders" AS PERMISSIVE FOR UPDATE TO public USING (app_is_platform() OR tenant_id = app_current_tenant()) WITH CHECK (app_is_platform() OR tenant_id = app_current_tenant());
--> statement-breakpoint
GRANT SELECT, INSERT ON orders, order_items, order_status_history, notifications TO deliveryhub_app;
--> statement-breakpoint
GRANT UPDATE (status, cancellation_reason, status_updated_at, updated_at) ON orders TO deliveryhub_app;
--> statement-breakpoint
GRANT UPDATE (read_at) ON notifications TO deliveryhub_app;