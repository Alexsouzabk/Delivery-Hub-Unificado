CREATE POLICY "store_payment_settings_public_read" ON "store_payment_settings" AS PERMISSIVE FOR SELECT TO public USING (COALESCE(current_setting('app.scope', true), '') IN ('', 'anonymous') AND EXISTS (
        SELECT 1 FROM stores s
        INNER JOIN tenants tn ON tn.id = s.tenant_id
        WHERE s.id = "store_payment_settings"."store_id"
          AND s.tenant_id = "store_payment_settings"."tenant_id"
          AND s.status = 'approved'
          AND tn.status = 'active'
      ));