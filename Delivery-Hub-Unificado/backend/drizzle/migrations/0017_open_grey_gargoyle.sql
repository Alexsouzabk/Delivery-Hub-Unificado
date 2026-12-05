CREATE TABLE "delivery_zones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"name" text NOT NULL,
	"postal_code_prefixes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"base_fee" numeric(10, 2) DEFAULT '0' NOT NULL,
	"per_km_fee" numeric(10, 2) DEFAULT '0' NOT NULL,
	"max_distance_km" numeric(8, 2) DEFAULT '10' NOT NULL,
	"weather_adjustment_percent" numeric(5, 2) DEFAULT '0' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "delivery_zones_fees_ck" CHECK ("delivery_zones"."base_fee" >= 0 AND "delivery_zones"."per_km_fee" >= 0),
	CONSTRAINT "delivery_zones_max_distance_ck" CHECK ("delivery_zones"."max_distance_km" > 0 AND "delivery_zones"."max_distance_km" <= 1000),
	CONSTRAINT "delivery_zones_weather_adjustment_ck" CHECK ("delivery_zones"."weather_adjustment_percent" BETWEEN -100 AND 100),
	CONSTRAINT "delivery_zones_sort_ck" CHECK ("delivery_zones"."sort_order" >= 0)
);
--> statement-breakpoint
ALTER TABLE "delivery_zones" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "store_settings" ADD COLUMN "latitude" numeric(9, 6);--> statement-breakpoint
ALTER TABLE "store_settings" ADD COLUMN "longitude" numeric(9, 6);--> statement-breakpoint
ALTER TABLE "store_settings" ADD COLUMN "default_courier_earning" numeric(10, 2) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "delivery_zones" ADD CONSTRAINT "delivery_zones_store_tenant_fk" FOREIGN KEY ("store_id","tenant_id") REFERENCES "public"."stores"("id","tenant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_zones_store_name_uq" ON "delivery_zones" USING btree ("store_id",lower("name"));--> statement-breakpoint
CREATE INDEX "delivery_zones_store_active_idx" ON "delivery_zones" USING btree ("store_id","is_active","sort_order");--> statement-breakpoint
CREATE POLICY "delivery_zones_tenant_isolation" ON "delivery_zones" AS PERMISSIVE FOR ALL TO public USING (app_is_platform() OR tenant_id = app_current_tenant()) WITH CHECK (app_is_platform() OR tenant_id = app_current_tenant());