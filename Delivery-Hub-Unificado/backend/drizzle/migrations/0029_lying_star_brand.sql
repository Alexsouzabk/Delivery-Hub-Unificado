ALTER TABLE "platform_charges" ADD COLUMN "delivery_fee_percent_snapshot" numeric(5, 2);--> statement-breakpoint
ALTER TABLE "subscription_plans" ADD COLUMN "delivery_fee_percent" numeric(5, 2) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "subscription_plans" ADD COLUMN "uses_platform_couriers" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "subscription_plans" ADD CONSTRAINT "subscription_plans_delivery_fee_percent_ck" CHECK ("subscription_plans"."delivery_fee_percent" BETWEEN 0 AND 100);--> statement-breakpoint
INSERT INTO "subscription_plans" ("name", "slug", "description", "monthly_fee", "commission_percent", "delivery_fee_percent", "uses_platform_couriers")
VALUES
  ('Simples', 'simples', 'Motoboy próprio: 5% do subtotal e 10% da taxa de entrega para DeliveryHub; 90% da taxa de entrega para o motoboy.', '50.00', '5.00', '10.00', false),
  ('Avançado', 'avancado', 'Motoboy DeliveryHub: mensalidade R$ 100,00 e 5% do subtotal dos produtos para DeliveryHub.', '100.00', '5.00', '0.00', true)
ON CONFLICT DO NOTHING;