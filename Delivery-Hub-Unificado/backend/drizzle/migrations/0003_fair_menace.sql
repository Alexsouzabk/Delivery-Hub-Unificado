CREATE TABLE "categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "categories" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "customer_addresses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"label" text NOT NULL,
	"postal_code" text NOT NULL,
	"street" text NOT NULL,
	"number" text NOT NULL,
	"complement" text,
	"neighborhood" text NOT NULL,
	"city" text NOT NULL,
	"state" text NOT NULL,
	"reference" text,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "customer_addresses" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "customer_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"last_used_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip" text,
	"user_agent" text,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"phone" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customers_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "customers_id_user_uq" UNIQUE("id","user_id")
);
--> statement-breakpoint
ALTER TABLE "customers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"price" numeric(10, 2) NOT NULL,
	"image_url" text,
	"is_available" boolean DEFAULT true NOT NULL,
	"sort_order" numeric(8, 0) DEFAULT '0' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_id_tenant_uq" UNIQUE("id","tenant_id"),
	CONSTRAINT "products_price_ck" CHECK ("products"."price" >= 0),
	CONSTRAINT "products_sort_order_ck" CHECK ("products"."sort_order" >= 0)
);
--> statement-breakpoint
ALTER TABLE "products" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "store_categories" (
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "store_categories_store_id_category_id_pk" PRIMARY KEY("store_id","category_id")
);
--> statement-breakpoint
ALTER TABLE "store_categories" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "store_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"phone" text,
	"address" text DEFAULT '' NOT NULL,
	"city" text DEFAULT '' NOT NULL,
	"state" text DEFAULT '' NOT NULL,
	"postal_code" text DEFAULT '' NOT NULL,
	"delivery_fee" numeric(10, 2) DEFAULT '0' NOT NULL,
	"minimum_order_amount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"estimated_delivery_minutes" numeric(3, 0) DEFAULT '45' NOT NULL,
	"accepting_orders" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "store_settings_delivery_fee_ck" CHECK ("store_settings"."delivery_fee" >= 0),
	CONSTRAINT "store_settings_minimum_order_ck" CHECK ("store_settings"."minimum_order_amount" >= 0),
	CONSTRAINT "store_settings_delivery_minutes_ck" CHECK ("store_settings"."estimated_delivery_minutes" BETWEEN 1 AND 999)
);
--> statement-breakpoint
ALTER TABLE "store_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "customer_addresses" ADD CONSTRAINT "customer_addresses_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_sessions" ADD CONSTRAINT "customer_sessions_customer_user_fk" FOREIGN KEY ("customer_id","user_id") REFERENCES "public"."customers"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_store_tenant_fk" FOREIGN KEY ("store_id","tenant_id") REFERENCES "public"."stores"("id","tenant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_categories" ADD CONSTRAINT "store_categories_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_categories" ADD CONSTRAINT "store_categories_store_tenant_fk" FOREIGN KEY ("store_id","tenant_id") REFERENCES "public"."stores"("id","tenant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_settings" ADD CONSTRAINT "store_settings_store_tenant_fk" FOREIGN KEY ("store_id","tenant_id") REFERENCES "public"."stores"("id","tenant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "categories_name_lower_uq" ON "categories" USING btree (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "categories_slug_uq" ON "categories" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "customer_addresses_customer_idx" ON "customer_addresses" USING btree ("customer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "customer_sessions_token_hash_uq" ON "customer_sessions" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "customer_sessions_customer_idx" ON "customer_sessions" USING btree ("customer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "products_store_slug_uq" ON "products" USING btree ("store_id","slug");--> statement-breakpoint
CREATE INDEX "products_tenant_store_idx" ON "products" USING btree ("tenant_id","store_id");--> statement-breakpoint
CREATE INDEX "products_category_idx" ON "products" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "store_categories_tenant_idx" ON "store_categories" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "store_settings_store_uq" ON "store_settings" USING btree ("store_id");--> statement-breakpoint
CREATE POLICY "stores_public_approved_read" ON "stores" AS PERMISSIVE FOR SELECT TO public USING ("stores"."status" = 'approved' AND EXISTS (
        SELECT 1 FROM tenants tn
        WHERE tn.id = "stores"."tenant_id" AND tn.status = 'active'
      ));--> statement-breakpoint
CREATE POLICY "tenants_public_active_read" ON "tenants" AS PERMISSIVE FOR SELECT TO public USING ("tenants"."status" = 'active');--> statement-breakpoint
CREATE POLICY "categories_public_read" ON "categories" AS PERMISSIVE FOR SELECT TO public USING ("categories"."is_active");--> statement-breakpoint
CREATE POLICY "categories_platform_manage" ON "categories" AS PERMISSIVE FOR ALL TO public USING (app_is_platform()) WITH CHECK (app_is_platform());--> statement-breakpoint
CREATE POLICY "customer_addresses_owner_isolation" ON "customer_addresses" AS PERMISSIVE FOR ALL TO public USING (app_is_platform() OR EXISTS (
        SELECT 1 FROM customers c
        WHERE c.id = "customer_addresses"."customer_id" AND c.user_id = app_current_user()
      )) WITH CHECK (app_is_platform() OR EXISTS (
        SELECT 1 FROM customers c
        WHERE c.id = "customer_addresses"."customer_id" AND c.user_id = app_current_user()
      ));--> statement-breakpoint
CREATE POLICY "customers_owner_isolation" ON "customers" AS PERMISSIVE FOR ALL TO public USING (app_is_platform() OR user_id = app_current_user()) WITH CHECK (app_is_platform() OR user_id = app_current_user());--> statement-breakpoint
CREATE POLICY "products_tenant_isolation" ON "products" AS PERMISSIVE FOR ALL TO public USING (app_is_platform() OR tenant_id = app_current_tenant()) WITH CHECK (app_is_platform() OR tenant_id = app_current_tenant());--> statement-breakpoint
CREATE POLICY "products_public_read" ON "products" AS PERMISSIVE FOR SELECT TO public USING ("products"."is_available" AND EXISTS (
        SELECT 1 FROM stores s
        INNER JOIN tenants tn ON tn.id = s.tenant_id
        WHERE s.id = "products"."store_id"
          AND s.tenant_id = "products"."tenant_id"
          AND s.status = 'approved'
          AND tn.status = 'active'
      ));--> statement-breakpoint
CREATE POLICY "store_categories_tenant_isolation" ON "store_categories" AS PERMISSIVE FOR ALL TO public USING (app_is_platform() OR tenant_id = app_current_tenant()) WITH CHECK (app_is_platform() OR tenant_id = app_current_tenant());--> statement-breakpoint
CREATE POLICY "store_categories_public_read" ON "store_categories" AS PERMISSIVE FOR SELECT TO public USING (EXISTS (
        SELECT 1 FROM stores s
        INNER JOIN tenants t ON t.id = s.tenant_id
        WHERE s.id = "store_categories"."store_id"
          AND s.tenant_id = "store_categories"."tenant_id"
          AND s.status = 'approved'
          AND t.status = 'active'
      ));--> statement-breakpoint
CREATE POLICY "store_settings_tenant_isolation" ON "store_settings" AS PERMISSIVE FOR ALL TO public USING (app_is_platform() OR tenant_id = app_current_tenant()) WITH CHECK (app_is_platform() OR tenant_id = app_current_tenant());--> statement-breakpoint
CREATE POLICY "store_settings_public_read" ON "store_settings" AS PERMISSIVE FOR SELECT TO public USING (EXISTS (
        SELECT 1 FROM stores s
        INNER JOIN tenants t ON t.id = s.tenant_id
        WHERE s.id = "store_settings"."store_id"
          AND s.tenant_id = "store_settings"."tenant_id"
          AND s.status = 'approved'
          AND t.status = 'active'
      ));
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'deliveryhub_app') THEN
    RAISE EXCEPTION 'A role deliveryhub_app não existe. Crie-a antes de migrar.';
  END IF;
END $$;
--> statement-breakpoint
GRANT SELECT ON categories TO deliveryhub_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON store_categories, customer_addresses TO deliveryhub_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON store_settings, customers, customer_sessions TO deliveryhub_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON products TO deliveryhub_app;
--> statement-breakpoint
INSERT INTO store_settings (tenant_id, store_id)
SELECT tenant_id, id FROM stores
ON CONFLICT (store_id) DO NOTHING;