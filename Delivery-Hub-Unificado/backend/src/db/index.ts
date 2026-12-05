import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/lib/env";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { pgPool?: Pool };

const pool = globalForDb.pgPool ?? new Pool({ connectionString: env.DATABASE_URL, max: 10 });
if (env.NODE_ENV !== "production") globalForDb.pgPool = pool;

export const db = drizzle(pool, { schema });
export type Db = typeof db;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Contexto de RLS. Definido SOMENTE pelo servidor, a partir da sessão validada.
 * - platform: administração da plataforma (vê todos os tenants).
 * - tenant: restrito ao tenant informado.
 * - anonymous: sem tenant; `userId` permite ler apenas os próprios papéis (resolução de login).
 */
export type RlsContext =
  | { scope: "platform"; userId: string }
  | { scope: "tenant"; tenantId: string; userId: string }
  | { scope: "anonymous"; userId?: string };

/** Abre uma transação e fixa o contexto de RLS (set_config local: expira no fim da transação). */
export async function withRls<T>(rls: RlsContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const tenantId = rls.scope === "tenant" ? rls.tenantId : "";
  const userId = rls.userId ?? "";
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('app.scope', ${rls.scope}, true), set_config('app.tenant_id', ${tenantId}, true), set_config('app.user_id', ${userId}, true)`,
    );
    return fn(tx);
  });
}

/** Verifica que a conexão da aplicação não consegue contornar o RLS (superuser, BYPASSRLS ou dona das tabelas). */
export async function assertRlsSafe(): Promise<void> {
  const res = await db.execute<{ rolsuper: boolean; rolbypassrls: boolean; owns_tables: boolean }>(sql`
    select r.rolsuper, r.rolbypassrls,
      exists (select 1 from pg_tables t where t.schemaname = 'public' and t.tableowner = current_user) as owns_tables
    from pg_roles r where r.rolname = current_user`);
  const row = res.rows[0];
  if (!row || row.rolsuper || row.rolbypassrls || row.owns_tables) {
    throw new Error(
      "DATABASE_URL usa uma role que ignora RLS (superuser, BYPASSRLS ou dona das tabelas). Use a role deliveryhub_app.",
    );
  }
}
