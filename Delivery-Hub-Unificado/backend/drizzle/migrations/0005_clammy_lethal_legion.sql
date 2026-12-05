ALTER POLICY "stores_public_approved_read" ON "stores" TO public USING (COALESCE(current_setting('app.scope', true), '') IN ('', 'anonymous')
        AND "stores"."status" = 'approved' AND EXISTS (
        SELECT 1 FROM tenants tn
        WHERE tn.id = "stores"."tenant_id" AND tn.status = 'active'
      ));--> statement-breakpoint
ALTER POLICY "tenants_public_active_read" ON "tenants" TO public USING (COALESCE(current_setting('app.scope', true), '') IN ('', 'anonymous') AND "tenants"."status" = 'active');--> statement-breakpoint
ALTER POLICY "products_public_read" ON "products" TO public USING (COALESCE(current_setting('app.scope', true), '') IN ('', 'anonymous')
        AND "products"."is_available" AND EXISTS (
        SELECT 1 FROM stores s
        INNER JOIN tenants tn ON tn.id = s.tenant_id
        WHERE s.id = "products"."store_id"
          AND s.tenant_id = "products"."tenant_id"
          AND s.status = 'approved'
          AND tn.status = 'active'
      ));--> statement-breakpoint
ALTER POLICY "store_categories_public_read" ON "store_categories" TO public USING (COALESCE(current_setting('app.scope', true), '') IN ('', 'anonymous') AND EXISTS (
        SELECT 1 FROM stores s
        INNER JOIN tenants t ON t.id = s.tenant_id
        WHERE s.id = "store_categories"."store_id"
          AND s.tenant_id = "store_categories"."tenant_id"
          AND s.status = 'approved'
          AND t.status = 'active'
      ));--> statement-breakpoint
ALTER POLICY "store_settings_public_read" ON "store_settings" TO public USING (COALESCE(current_setting('app.scope', true), '') IN ('', 'anonymous') AND EXISTS (
        SELECT 1 FROM stores s
        INNER JOIN tenants t ON t.id = s.tenant_id
        WHERE s.id = "store_settings"."store_id"
          AND s.tenant_id = "store_settings"."tenant_id"
          AND s.status = 'approved'
          AND t.status = 'active'
      ));