import "dotenv/config";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ForbiddenError } from "@/lib/errors";
import type { AuthContext } from "@/lib/permissions";
import type { Permission } from "@/lib/permissions/catalog";

const hasEnv = !!process.env.DATABASE_URL && !!process.env.DATABASE_ADMIN_URL && !!process.env.REDIS_URL;
const d = hasEnv ? describe : describe.skip;

d("autenticação e criação de contas (Postgres + Redis reais)", () => {
  const admin = new Pool({ connectionString: process.env.DATABASE_ADMIN_URL, max: 2 });
  const run = randomUUID().slice(0, 8);
  const email = `dono-${run}@teste.com`;
  const password = "senha-super-segura-1";
  const meta = { ip: `10.0.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`, userAgent: "vitest" };
  let platformCtx: AuthContext;
  let created: { tenantId: string; storeId: string; ownerId: string };

  beforeAll(async () => {
    const { rows } = await admin.query("select id from users where email = lower($1)", [process.env.SEED_ADMIN_EMAIL]);
    const adminId = rows[0]?.id;
    if (!adminId) throw new Error("Execute `pnpm db:seed` antes dos testes de integração.");
    const { ALL_PERMISSIONS } = await import("@/lib/permissions/catalog");
    platformCtx = {
      userId: adminId, email: "admin", name: "Admin", scope: "platform", tenantId: null, storeId: null,
      roles: ["platform_admin"], permissions: new Set<Permission>(ALL_PERMISSIONS),
    };
  });

  afterAll(async () => {
    if (created) {
      await admin.query("delete from sessions where user_id = $1", [created.ownerId]);
      await admin.query("delete from audit_logs where tenant_id = $1 or actor_user_id = $2::uuid or entity_id = $2::text", [created.tenantId, created.ownerId]);
      await admin.query("delete from user_roles where tenant_id = $1", [created.tenantId]);
      await admin.query("delete from stores where tenant_id = $1", [created.tenantId]);
      await admin.query("delete from tenants where id = $1", [created.tenantId]);
      await admin.query("delete from users where id = $1", [created.ownerId]);
    }
    await admin.query("delete from audit_logs where action='auth.login.failure' and metadata->>'emailHash' is not null and created_at > now() - interval '1 hour'");
    await admin.end();
  });

  it("plataforma cria conta + loja + proprietário e audita tudo na mesma transação", async () => {
    const { createTenantWithStore } = await import("@/modules/tenants/service");
    created = await createTenantWithStore(
      platformCtx,
      { tenantName: "Rede Teste", tenantSlug: `rede-${run}`, storeName: "Loja Teste", storeSlug: `loja-${run}`, ownerName: "Dono", ownerEmail: email, ownerPassword: password },
      meta,
    );
    const { rows } = await admin.query("select action from audit_logs where tenant_id=$1 order by action", [created.tenantId]);
    expect(rows.map((r) => r.action)).toEqual(["store.created", "tenant.created", "user.created"]);
  });

  it("duplicidade vira ConflictError e não deixa lixo (rollback)", async () => {
    const { createTenantWithStore } = await import("@/modules/tenants/service");
    const { ConflictError } = await import("@/lib/errors");
    await expect(
      createTenantWithStore(platformCtx, { tenantName: "Outra", tenantSlug: `outra-${run}`, storeName: "L", storeSlug: `l-${run}`, ownerName: "Dono 2", ownerEmail: email, ownerPassword: password }, meta),
    ).rejects.toBeInstanceOf(ConflictError);
    const { rows } = await admin.query("select 1 from tenants where slug=$1", [`outra-${run}`]);
    expect(rows).toHaveLength(0);
  });

  it("usuário de tenant não pode criar contas", async () => {
    const { createTenantWithStore } = await import("@/modules/tenants/service");
    const tenantCtx: AuthContext = { ...platformCtx, scope: "tenant", tenantId: created.tenantId, permissions: new Set<Permission>(["dashboard:view"]) };
    await expect(
      createTenantWithStore(tenantCtx, { tenantName: "X", tenantSlug: `x-${run}`, storeName: "X", storeSlug: `xx-${run}`, ownerName: "X", ownerEmail: `x-${run}@t.com`, ownerPassword: password }, meta),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("login, sessão, contexto de autorização e logout", async () => {
    const { login } = await import("@/modules/auth/service");
    const { validateSession, revokeSession } = await import("@/modules/auth/session");
    const { loadAuthContext } = await import("@/modules/auth/context");

    const bad = await login({ email, password: "errada" }, meta);
    expect(bad).toEqual({ ok: false, reason: "invalid" });

    const ok = await login({ email, password }, meta);
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    const stored = await admin.query("select token_hash from sessions where user_id=$1", [created.ownerId]);
    expect(stored.rows[0].token_hash).not.toBe(ok.token); // só o hash vai ao banco

    const session = await validateSession(ok.token);
    expect(session?.user.id).toBe(created.ownerId);
    const ctx = await loadAuthContext(session!.user);
    expect(ctx?.scope).toBe("tenant");
    expect(ctx?.tenantId).toBe(created.tenantId);
    expect(ctx?.permissions.has("dashboard:view")).toBe(true);
    expect(ctx?.permissions.has("tenants:create")).toBe(false);

    await revokeSession(ok.token);
    expect(await validateSession(ok.token)).toBeNull();
  });

  it("conta suspensa perde acesso", async () => {
    const { loadAuthContext } = await import("@/modules/auth/context");
    await admin.query("update tenants set status='suspended' where id=$1", [created.tenantId]);
    expect(await loadAuthContext({ id: created.ownerId, email, name: "Dono" })).toBeNull();
    await admin.query("update tenants set status='active' where id=$1", [created.tenantId]);
  });

  it("rate limit por e-mail bloqueia após 5 tentativas (Redis)", async () => {
    const { login } = await import("@/modules/auth/service");
    const target = `alvo-${run}@teste.com`;
    const m = { ip: `172.16.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`, userAgent: "vitest" };
    const results = [];
    for (let i = 0; i < 6; i++) results.push(await login({ email: target, password: "x" }, m));
    expect(results.slice(0, 5).every((r) => !r.ok && r.reason === "invalid")).toBe(true);
    expect(results[5]).toMatchObject({ ok: false, reason: "rate_limited" });
  });
});
