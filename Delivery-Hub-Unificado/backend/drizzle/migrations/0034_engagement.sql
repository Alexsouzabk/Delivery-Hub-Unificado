CREATE TYPE "public"."coupon_type" AS ENUM('percentage', 'fixed_amount', 'free_delivery');--> statement-breakpoint
CREATE TYPE "public"."order_message_sender" AS ENUM('customer', 'courier');--> statement-breakpoint
CREATE TABLE "order_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"sender_user_id" uuid NOT NULL,
	"sender" "order_message_sender" NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "order_messages_body_ck" CHECK (length(btrim("order_messages"."body")) BETWEEN 1 AND 300)
);
--> statement-breakpoint
ALTER TABLE "order_messages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "store_coupons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"code" text NOT NULL,
	"type" "coupon_type" NOT NULL,
	"value" numeric(10, 2) DEFAULT '0' NOT NULL,
	"minimum_order_amount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"usage_limit" integer DEFAULT 0 NOT NULL,
	"usage_count" integer DEFAULT 0 NOT NULL,
	"valid_from" timestamp with time zone NOT NULL,
	"valid_until" timestamp with time zone NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "store_coupons_code_ck" CHECK ("store_coupons"."code" ~ '^[A-Z0-9_-]{3,30}$'),
	CONSTRAINT "store_coupons_value_ck" CHECK ("store_coupons"."value" >= 0 AND ("store_coupons"."type" <> 'percentage' OR "store_coupons"."value" BETWEEN 1 AND 100)),
	CONSTRAINT "store_coupons_minimum_ck" CHECK ("store_coupons"."minimum_order_amount" >= 0),
	CONSTRAINT "store_coupons_usage_ck" CHECK ("store_coupons"."usage_limit" >= 0 AND "store_coupons"."usage_count" >= 0),
	CONSTRAINT "store_coupons_period_ck" CHECK ("store_coupons"."valid_until" > "store_coupons"."valid_from")
);
--> statement-breakpoint
ALTER TABLE "store_coupons" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "store_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"customer_user_id" uuid NOT NULL,
	"customer_name" text NOT NULL,
	"items_summary" text DEFAULT '' NOT NULL,
	"rating" integer NOT NULL,
	"comment" text DEFAULT '' NOT NULL,
	"reply" text,
	"replied_at" timestamp with time zone,
	"replied_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "store_reviews_rating_ck" CHECK ("store_reviews"."rating" BETWEEN 1 AND 5),
	CONSTRAINT "store_reviews_comment_ck" CHECK (length("store_reviews"."comment") <= 1000),
	CONSTRAINT "store_reviews_reply_ck" CHECK ("store_reviews"."reply" IS NULL OR length(btrim("store_reviews"."reply")) BETWEEN 1 AND 1000)
);
--> statement-breakpoint
ALTER TABLE "store_reviews" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "order_messages" ADD CONSTRAINT "order_messages_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_messages" ADD CONSTRAINT "order_messages_sender_user_id_users_id_fk" FOREIGN KEY ("sender_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_coupons" ADD CONSTRAINT "store_coupons_store_tenant_fk" FOREIGN KEY ("store_id","tenant_id") REFERENCES "public"."stores"("id","tenant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_reviews" ADD CONSTRAINT "store_reviews_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_reviews" ADD CONSTRAINT "store_reviews_customer_user_id_users_id_fk" FOREIGN KEY ("customer_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_reviews" ADD CONSTRAINT "store_reviews_replied_by_user_id_users_id_fk" FOREIGN KEY ("replied_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_reviews" ADD CONSTRAINT "store_reviews_store_tenant_fk" FOREIGN KEY ("store_id","tenant_id") REFERENCES "public"."stores"("id","tenant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "order_messages_order_created_idx" ON "order_messages" USING btree ("order_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "store_coupons_store_code_uq" ON "store_coupons" USING btree ("store_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "store_reviews_order_uq" ON "store_reviews" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "store_reviews_store_created_idx" ON "store_reviews" USING btree ("store_id","created_at");--> statement-breakpoint
CREATE POLICY "order_messages_participants_read" ON "order_messages" AS PERMISSIVE FOR SELECT TO public USING (app_is_platform()
        OR EXISTS (SELECT 1 FROM orders o WHERE o.id = "order_messages"."order_id" AND o.customer_user_id = app_current_user())
        OR EXISTS (
          SELECT 1 FROM delivery_jobs j INNER JOIN couriers c ON c.id = j.courier_id
          WHERE j.order_id = "order_messages"."order_id" AND c.user_id = app_current_user()
            AND j.status IN ('accepted', 'picked_up', 'in_transit', 'delivered')
        ));--> statement-breakpoint
CREATE POLICY "order_messages_participants_insert" ON "order_messages" AS PERMISSIVE FOR INSERT TO public WITH CHECK (sender_user_id = app_current_user() AND (
        (sender = 'customer' AND EXISTS (
          SELECT 1 FROM orders o WHERE o.id = "order_messages"."order_id" AND o.customer_user_id = app_current_user()
            AND o.status IN ('awaiting_courier', 'picked_up', 'in_transit')
        ))
        OR (sender = 'courier' AND EXISTS (
          SELECT 1 FROM delivery_jobs j INNER JOIN couriers c ON c.id = j.courier_id
          WHERE j.order_id = "order_messages"."order_id" AND c.user_id = app_current_user()
            AND j.status IN ('accepted', 'picked_up', 'in_transit')
        ))
      ));--> statement-breakpoint
CREATE POLICY "store_coupons_public_read" ON "store_coupons" AS PERMISSIVE FOR SELECT TO public USING (app_is_platform() OR (tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
))
        OR (is_active AND now() BETWEEN valid_from AND valid_until AND (usage_limit = 0 OR usage_count < usage_limit)));--> statement-breakpoint
CREATE POLICY "store_coupons_store_manage" ON "store_coupons" AS PERMISSIVE FOR ALL TO public USING (app_is_platform() OR (tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
))) WITH CHECK (app_is_platform() OR (tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
)));--> statement-breakpoint
CREATE POLICY "store_reviews_public_read" ON "store_reviews" AS PERMISSIVE FOR SELECT TO public USING (true);--> statement-breakpoint
CREATE POLICY "store_reviews_customer_insert" ON "store_reviews" AS PERMISSIVE FOR INSERT TO public WITH CHECK (customer_user_id = app_current_user() AND reply IS NULL AND EXISTS (
        SELECT 1 FROM orders o
        WHERE o.id = "store_reviews"."order_id" AND o.customer_user_id = app_current_user()
          AND o.store_id = "store_reviews"."store_id" AND o.tenant_id = "store_reviews"."tenant_id" AND o.status = 'delivered'
      ));--> statement-breakpoint
CREATE POLICY "store_reviews_store_reply" ON "store_reviews" AS PERMISSIVE FOR UPDATE TO public USING (app_is_platform() OR (tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
))) WITH CHECK (app_is_platform() OR (tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
)));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "store_coupons" TO deliveryhub_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "store_reviews" TO deliveryhub_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON "order_messages" TO deliveryhub_app;
