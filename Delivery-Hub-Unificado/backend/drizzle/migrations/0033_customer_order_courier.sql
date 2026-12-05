-- Dados mínimos do motoboy de um pedido para o cliente dono do pedido.
-- SECURITY DEFINER evita abrir as políticas de couriers/delivery_jobs (e a recursão orders <-> delivery_jobs).
CREATE OR REPLACE FUNCTION app_customer_order_courier(p_order_id uuid)
RETURNS TABLE(courier_name text, courier_phone text, job_status delivery_job_status)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT u.name, c.phone, j.status
  FROM orders o
  JOIN delivery_jobs j ON j.order_id = o.id AND j.status IN ('accepted', 'picked_up', 'in_transit', 'delivered')
  JOIN couriers c ON c.id = j.courier_id
  JOIN users u ON u.id = c.user_id
  WHERE o.id = p_order_id AND o.customer_user_id = app_current_user()
  ORDER BY j.created_at DESC
  LIMIT 1
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_customer_order_courier(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_customer_order_courier(uuid) TO deliveryhub_app;
