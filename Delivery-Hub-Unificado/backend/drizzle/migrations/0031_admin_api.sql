ALTER TABLE "platform_settings" ADD COLUMN "default_commission_percent" numeric(5, 2) DEFAULT '12.00' NOT NULL;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD COLUMN "card_fee_percent" numeric(5, 2) DEFAULT '0.00' NOT NULL;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "cnpj" text;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "commission_percent" numeric(5, 2);--> statement-breakpoint
CREATE UNIQUE INDEX "tenants_cnpj_uq" ON "tenants" USING btree ("cnpj");--> statement-breakpoint
ALTER TABLE "platform_settings" ADD CONSTRAINT "platform_settings_commission_ck" CHECK ("platform_settings"."default_commission_percent" BETWEEN 0 AND 100 AND "platform_settings"."card_fee_percent" BETWEEN 0 AND 100);--> statement-breakpoint
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_cnpj_ck" CHECK ("tenants"."cnpj" IS NULL OR "tenants"."cnpj" ~ '^[0-9]{14}$');--> statement-breakpoint
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_commission_ck" CHECK ("tenants"."commission_percent" IS NULL OR "tenants"."commission_percent" BETWEEN 0 AND 100);