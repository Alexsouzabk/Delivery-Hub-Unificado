ALTER TABLE "pos_sales" DROP CONSTRAINT "pos_sales_total_ck";--> statement-breakpoint
ALTER TABLE "pos_sales" ADD COLUMN "delivery_fee" numeric(10, 2) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "pos_sales" ADD CONSTRAINT "pos_sales_delivery_fee_ck" CHECK ("pos_sales"."delivery_fee" >= 0);--> statement-breakpoint
ALTER TABLE "pos_sales" ADD CONSTRAINT "pos_sales_total_ck" CHECK ("pos_sales"."total" = "pos_sales"."subtotal" + "pos_sales"."delivery_fee" - "pos_sales"."discount");