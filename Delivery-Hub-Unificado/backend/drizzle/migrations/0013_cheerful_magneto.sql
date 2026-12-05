ALTER TABLE "cash_registers" DROP CONSTRAINT "cash_registers_close_values_ck";--> statement-breakpoint
ALTER TABLE "pos_sale_status_history" DROP CONSTRAINT "pos_sale_status_history_cancel_reason_ck";--> statement-breakpoint
ALTER TABLE "pos_sales" DROP CONSTRAINT "pos_sales_delivery_address_ck";--> statement-breakpoint
ALTER TABLE "pos_sales" DROP CONSTRAINT "pos_sales_cancel_reason_ck";--> statement-breakpoint
ALTER TABLE "cash_registers" ADD CONSTRAINT "cash_registers_close_values_ck" CHECK ("cash_registers"."status" = 'open' OR (
      "cash_registers"."closed_at" IS NOT NULL AND "cash_registers"."closed_by_user_id" IS NOT NULL
      AND "cash_registers"."closing_expected" IS NOT NULL AND "cash_registers"."closing_counted" IS NOT NULL
      AND "cash_registers"."closing_difference" IS NOT NULL
      AND "cash_registers"."closing_difference" = "cash_registers"."closing_counted" - "cash_registers"."closing_expected"
    ));--> statement-breakpoint
ALTER TABLE "pos_sale_status_history" ADD CONSTRAINT "pos_sale_status_history_cancel_reason_ck" CHECK ("pos_sale_status_history"."to_status" <> 'cancelled' OR (
      "pos_sale_status_history"."reason" IS NOT NULL AND length(btrim("pos_sale_status_history"."reason")) BETWEEN 5 AND 500
    ));--> statement-breakpoint
ALTER TABLE "pos_sales" ADD CONSTRAINT "pos_sales_delivery_address_ck" CHECK ("pos_sales"."sale_type" <> 'delivery' OR (
      "pos_sales"."delivery_address" IS NOT NULL AND length(btrim("pos_sales"."delivery_address")) > 0
    ));--> statement-breakpoint
ALTER TABLE "pos_sales" ADD CONSTRAINT "pos_sales_cancel_reason_ck" CHECK ("pos_sales"."status" <> 'cancelled' OR (
      "pos_sales"."cancellation_reason" IS NOT NULL AND length(btrim("pos_sales"."cancellation_reason")) BETWEEN 5 AND 500
      AND "pos_sales"."cancelled_at" IS NOT NULL
    ));