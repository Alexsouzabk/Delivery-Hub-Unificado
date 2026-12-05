-- Comissão e taxa de cartão efetivas da loja do tenant atual (platform_settings é restrita à plataforma).
CREATE OR REPLACE FUNCTION app_current_store_fees()
RETURNS TABLE(commission_percent numeric, card_fee_percent numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT
    coalesce(t.commission_percent, (SELECT ps.default_commission_percent FROM platform_settings ps LIMIT 1), 12),
    coalesce((SELECT ps.card_fee_percent FROM platform_settings ps LIMIT 1), 0)
  FROM tenants t
  WHERE t.id = app_current_tenant()
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_current_store_fees() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_current_store_fees() TO deliveryhub_app;

--> statement-breakpoint
ALTER FUNCTION app_customer_order_courier(uuid) SET search_path = public, pg_temp;
