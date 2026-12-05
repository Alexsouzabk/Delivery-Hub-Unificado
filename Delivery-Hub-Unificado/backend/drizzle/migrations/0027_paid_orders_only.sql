ALTER POLICY "orders_customer_create" ON "orders" TO public WITH CHECK (customer_user_id = app_current_user()
        AND status = 'received'
        AND payment_status = 'pending'
        AND EXISTS (
          SELECT 1 FROM customers c
          WHERE c.id = "orders"."customer_id" AND c.user_id = "orders"."customer_user_id"
        )
        AND EXISTS (
          SELECT 1 FROM stores s
          INNER JOIN "tenants" tn ON tn.id = s.tenant_id
          WHERE s.id = "orders"."store_id" AND s.tenant_id = "orders"."tenant_id"
            AND s.status = 'approved' AND tn.status = 'active'
        ));--> statement-breakpoint
GRANT UPDATE (payment_status, updated_at) ON "orders" TO deliveryhub_app;