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
)) OR user_id = app_current_user());