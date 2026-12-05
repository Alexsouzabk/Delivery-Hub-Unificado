CREATE POLICY "delivery_jobs_assigned_courier_update" ON "delivery_jobs" AS PERMISSIVE FOR UPDATE TO public USING (EXISTS (
        SELECT 1 FROM couriers c WHERE c.id = "delivery_jobs"."courier_id" AND c.user_id = app_current_user()
      )) WITH CHECK (EXISTS (
        SELECT 1 FROM couriers c WHERE c.id = "delivery_jobs"."courier_id" AND c.user_id = app_current_user()
      ));--> statement-breakpoint
ALTER POLICY "couriers_manager_or_self_update" ON "couriers" TO public USING ((tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
)) OR user_id = app_current_user()) WITH CHECK ((tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
))
        OR (user_id = app_current_user() AND (
          NOT is_online OR EXISTS (
            SELECT 1 FROM courier_documents d
            WHERE d.courier_id = "couriers"."id" AND d.tenant_id = "couriers"."tenant_id"
              AND d.store_id = "couriers"."store_id" AND d.status = 'approved'
              AND (d.expires_at IS NULL OR d.expires_at >= CURRENT_DATE)
            GROUP BY d.courier_id
            HAVING count(DISTINCT d.document_type) = 3
          )
        )));--> statement-breakpoint
ALTER POLICY "delivery_jobs_tenant_or_assigned_courier" ON "delivery_jobs" TO public USING (app_is_platform() OR (tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
)) OR EXISTS (
        SELECT 1 FROM couriers c WHERE c.id = "delivery_jobs"."courier_id" AND c.user_id = app_current_user()
      )) WITH CHECK (app_is_platform() OR (tenant_id = app_current_tenant() AND NOT EXISTS (
  SELECT 1 FROM user_roles ur
  INNER JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = app_current_user()
    AND r.key IN ('courier_own', 'courier_third_party')
)));