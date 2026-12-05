#!/bin/sh
# Cria a role usada pela aplicação. Ela NÃO é dona das tabelas e NÃO ignora RLS.
set -e
psql -v ON_ERROR_STOP=1 -v app_pw="$APP_DB_PASSWORD" --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
CREATE ROLE deliveryhub_app LOGIN PASSWORD :'app_pw' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
GRANT CONNECT ON DATABASE deliveryhub TO deliveryhub_app;
SQL
