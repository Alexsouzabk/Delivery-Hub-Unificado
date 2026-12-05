import "dotenv/config";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const hasDb = !!process.env.DATABASE_URL && !!process.env.DATABASE_ADMIN_URL;
const d = hasDb ? describe : describe.skip;

d("isolamento multi-tenant (PostgreSQL real, RLS)", () => {
  const admin = new Pool({ connectionString: process.env.DATABASE_ADMIN_URL, max: 2 });
  const run = randomUUID().slice(0, 8);
  const ids = { tenantA: "", tenantB: "", storeA: "", storeB: "", user: "" };
  let mod: typeof import("@/db");
  let schema: typeof import("@/db/schema");
  let eq: typeof import("drizzle-orm").eq;

  beforeAll(async () => {
    mod = await import("@/db");
    schema = await import("@/db/schema");
    eq = (await import("drizzle-orm")).eq;
    const ins = async (sql: string, p: unknown[]) => (await admin.query(sql, p)).rows[0].id as string;
    ids.tenantA = await ins("insert into tenants(name,slug,status) values ($1,$2,'active') returning id", ["A", `a-${run}`]);
    ids.tenantB = await ins("insert into tenants(name,slug,status) values ($1,$2,'active') returning id", ["B", `b-${run}`]);
    ids.storeA = await ins("insert into stores(tenant_id,name,slug,status) values ($1,'LojaA',$2,'approved') returning id", [ids.tenantA, `la-${run}`]);
    ids.storeB = await ins("insert into stores(tenant_id,name,slug,status) values ($1,'LojaB',$2,'approved') returning id", [ids.tenantB, `lb-${run}`]);
    ids.user = await ins("insert into users(email,name,password_hash) values ($1,'U','x') returning id", [`rls-${run}@t.com`]);
  });

  afterAll(async () => {
    await admin.query("delete from audit_logs where tenant_id = any($1)", [[ids.tenantA, ids.tenantB]]);
    await admin.query("delete from user_roles where user_id = $1", [ids.user]);
    await admin.query("delete from stores where tenant_id = any($1)", [[ids.tenantA, ids.tenantB]]);
    await admin.query("delete from tenants where id = any($1)", [[ids.tenantA, ids.tenantB]]);
    await admin.query("delete from users where id = $1", [ids.user]);
    await admin.end();
  });

  it("a role da aplicação não ignora RLS", async () => {
    await expect(mod.assertRlsSafe()).resolves.toBeUndefined();
  });

  it("tenant A enxerga só a própria loja e a própria conta", async () => {
    const ctx = { scope: "tenant", tenantId: ids.tenantA, userId: ids.user } as const;
    const st = await mod.withRls(ctx, (tx) => tx.select().from(schema.stores));
    expect(st.map((s) => s.id)).toEqual([ids.storeA]);
    const tn = await mod.withRls(ctx, (tx) => tx.select().from(schema.tenants));
    expect(tn.map((t) => t.id)).toEqual([ids.tenantA]);
  });

  it("mesmo pedindo o ID da loja de B, tenant A não recebe nada (troca de ID)", async () => {
    const rows = await mod.withRls({ scope: "tenant", tenantId: ids.tenantA, userId: ids.user }, (tx) =>
      tx.select().from(schema.stores).where(eq(schema.stores.id, ids.storeB)),
    );
    expect(rows).toHaveLength(0);
  });

  it("o escopo público vê lojas aprovadas para o marketplace", async () => {
    const rows = await mod.withRls({ scope: "anonymous" }, (tx) => tx.select().from(schema.stores));
    expect(rows.map((store) => store.id)).toContain(ids.storeA);
    expect(rows.map((store) => store.id)).toContain(ids.storeB);
    const publicRows = await mod.db.select().from(schema.stores);
    expect(publicRows.map((store) => store.id)).toContain(ids.storeA);
    expect(publicRows.map((store) => store.id)).toContain(ids.storeB);
  });

  it("tenant A não consegue inserir nem alterar dados de B", async () => {
    const ctx = { scope: "tenant", tenantId: ids.tenantA, userId: ids.user } as const;
    await expect(
      mod.withRls(ctx, (tx) => tx.insert(schema.stores).values({ tenantId: ids.tenantB, name: "X", slug: `x-${run}` })),
    ).rejects.toThrow();
    const upd = await mod.withRls(ctx, (tx) =>
      tx.update(schema.stores).set({ name: "hack" }).where(eq(schema.stores.id, ids.storeB)).returning(),
    );
    expect(upd).toHaveLength(0);
    const { rows } = await admin.query("select name from stores where id=$1", [ids.storeB]);
    expect(rows[0].name).toBe("LojaB");
  });

  it("tenant não cria tenants; plataforma enxerga todos", async () => {
    await expect(
      mod.withRls({ scope: "tenant", tenantId: ids.tenantA, userId: ids.user }, (tx) =>
        tx.insert(schema.tenants).values({ name: "Z", slug: `z-${run}` }),
      ),
    ).rejects.toThrow();
    const all = await mod.withRls({ scope: "platform", userId: ids.user }, (tx) => tx.select().from(schema.tenants));
    const found = all.map((t) => t.id);
    expect(found).toContain(ids.tenantA);
    expect(found).toContain(ids.tenantB);
  });

  it("auditoria: append-only e isolada por tenant", async () => {
    const A = { scope: "tenant", tenantId: ids.tenantA, userId: ids.user } as const;
    await mod.withRls(A, (tx) => tx.insert(schema.auditLogs).values({ tenantId: ids.tenantA, action: "t.a", entityType: "x" }));
    await expect(
      mod.withRls(A, (tx) => tx.insert(schema.auditLogs).values({ tenantId: ids.tenantB, action: "t.b", entityType: "x" })),
    ).rejects.toThrow();
    await expect(mod.withRls(A, (tx) => tx.update(schema.auditLogs).set({ action: "alterado" }))).rejects.toThrow();
    await expect(mod.withRls(A, (tx) => tx.delete(schema.auditLogs))).rejects.toThrow();
    const B = { scope: "tenant", tenantId: ids.tenantB, userId: ids.user } as const;
    expect(await mod.withRls(B, (tx) => tx.select().from(schema.auditLogs))).toHaveLength(0);
  });

  it("FK composta impede vincular usuário a loja de outro tenant", async () => {
    const roleId = (await admin.query("select id from roles where key='store_manager'")).rows[0].id;
    await expect(
      admin.query("insert into user_roles(user_id, role_id, tenant_id, store_id) values ($1,$2,$3,$4)", [ids.user, roleId, ids.tenantA, ids.storeB]),
    ).rejects.toThrow();
  });
});
