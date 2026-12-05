-- Privilégios mínimos para a role da aplicação (que não é dona das tabelas e não ignora RLS).
-- audit_logs é append-only: sem UPDATE/DELETE. Catálogo de permissões é somente leitura (gerido por seed).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'deliveryhub_app') THEN
    RAISE EXCEPTION 'A role deliveryhub_app não existe. Crie-a antes de migrar (veja docker/postgres/init/01-app-role.sh).';
  END IF;
END $$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO deliveryhub_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON tenants, stores, users TO deliveryhub_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON sessions, user_roles TO deliveryhub_app;
--> statement-breakpoint
GRANT SELECT ON roles, permissions, role_permissions TO deliveryhub_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON audit_logs TO deliveryhub_app;
