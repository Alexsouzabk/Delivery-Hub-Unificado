CREATE TABLE "platform_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"normal_courier_per_km" numeric(10, 2) DEFAULT '3.00' NOT NULL,
	"rainy_courier_per_km" numeric(10, 2) DEFAULT '6.00' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "platform_settings_courier_rates_ck" CHECK ("platform_settings"."normal_courier_per_km" > 0 AND "platform_settings"."rainy_courier_per_km" >= "platform_settings"."normal_courier_per_km")
);
--> statement-breakpoint
ALTER TABLE "platform_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "platform_settings_platform_manage" ON "platform_settings" AS PERMISSIVE FOR ALL TO public USING (app_is_platform()) WITH CHECK (app_is_platform());