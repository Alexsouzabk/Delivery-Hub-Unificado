import "dotenv/config";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AuthContext } from "@/lib/permissions";
import type { Permission } from "@/lib/permissions/catalog";

const hasEnv = !!process.env.DATABASE_URL && !!process.env.DATABASE_ADMIN_URL && !!process.env.REDIS_URL;
const d = hasEnv ? describe : describe.skip;

d("lojas, catálogo e clientes do marketplace", () => {
  const admin = new Pool({ connectionString: process.env.DATABASE_ADMIN_URL, max: 2 });
  const run = randomUUID().slice(0, 8);
  const ids = { tenant: "", store: "", pendingTenant: "", pendingStore: "", category: "", product: "", customerUser: "", tenantUser: "", platformUser: "" };
  let customerId = "";
  const customerTokens: string[] = [];
  let tenantCtx: AuthContext;
  let platformCtx: AuthContext;

  beforeAll(async () => {
    const insertId = async (query: string, values: unknown[]) => (await admin.query(query, values)).rows[0].id as string;
    ids.tenant = await insertId("insert into tenants(name,slug,status) values($1,$2,'active') returning id", ["Marketplace", `market-${run}`]);
    ids.store = await insertId("insert into stores(tenant_id,name,slug,status) values($1,$2,$3,'approved') returning id", [ids.tenant, "Loja pública", `public-${run}`]);
    ids.pendingTenant = await insertId("insert into tenants(name,slug,status) values($1,$2,'active') returning id", ["Pendente", `pending-${run}`]);
    ids.pendingStore = await insertId("insert into stores(tenant_id,name,slug,status) values($1,$2,$3,'pending') returning id", [ids.pendingTenant, "Loja pendente", `waiting-${run}`]);
    ids.tenantUser = await insertId("insert into users(email,name,password_hash) values($1,'Gerente','x') returning id", [`gerente-${run}@teste.com`]);
    const adminUser = (await admin.query("select id from users where email=lower($1)", [process.env.SEED_ADMIN_EMAIL])).rows[0];
    if (!adminUser) throw new Error("Execute `pnpm db:seed` antes dos testes de integração.");
    ids.platformUser = adminUser.id as string;
    const permissions = new Set<Permission>(["stores:update", "store_settings:read", "store_settings:update", "categories:read", "categories:manage", "products:read", "products:manage"]);
    tenantCtx = {
      userId: ids.tenantUser, email: `gerente-${run}@teste.com`, name: "Gerente", scope: "tenant",
      tenantId: ids.tenant, storeId: ids.store, roles: ["store_owner"], permissions,
    };
    const { ALL_PERMISSIONS } = await import("@/lib/permissions/catalog");
    platformCtx = {
      userId: ids.platformUser, email: "admin", name: "Admin", scope: "platform",
      tenantId: null, storeId: null, roles: ["platform_admin"], permissions: new Set<Permission>(ALL_PERMISSIONS),
    };
    await admin.query("insert into store_settings(tenant_id,store_id,accepting_orders) values($1,$2,true),($3,$4,true)", [
      ids.tenant, ids.store, ids.pendingTenant, ids.pendingStore,
    ]);
    ids.category = (await admin.query("select id from categories where slug='bebidas'")).rows[0].id as string;
    await admin.query("insert into store_categories(tenant_id,store_id,category_id) values($1,$2,$3)", [ids.tenant, ids.store, ids.category]);
    ids.product = await insertId(
      "insert into products(tenant_id,store_id,category_id,name,slug,price) values($1,$2,$3,'Produto público',$4,12.50) returning id",
      [ids.tenant, ids.store, ids.category, `produto-${run}`],
    );
    await admin.query(
      "insert into products(tenant_id,store_id,category_id,name,slug,price) values($1,$2,$3,'Produto oculto',$4,5.00)",
      [ids.pendingTenant, ids.pendingStore, ids.category, `oculto-${run}`],
    );
  });

  afterAll(async () => {
    if (customerTokens.length) {
      const { revokeCustomerSession } = await import("@/modules/customers/session");
      await Promise.all(customerTokens.map(revokeCustomerSession));
    }
    if (customerId) {
      await admin.query("delete from audit_logs where actor_user_id=$1", [ids.customerUser]);
      await admin.query("delete from users where id=$1", [ids.customerUser]);
    }
    const storeIds = [ids.store, ids.pendingStore].filter(Boolean);
    const tenantIds = [ids.tenant, ids.pendingTenant].filter(Boolean);
    if (tenantIds.length || ids.tenantUser) {
      await admin.query("delete from audit_logs where tenant_id = any($1::uuid[]) or actor_user_id = any($2::uuid[])", [
        tenantIds, ids.tenantUser ? [ids.tenantUser] : [],
      ]);
    }
    if (ids.tenantUser) await admin.query("delete from users where id=$1", [ids.tenantUser]);
    if (storeIds.length) await admin.query("delete from stores where id = any($1::uuid[])", [storeIds]);
    if (tenantIds.length) await admin.query("delete from tenants where id = any($1::uuid[])", [tenantIds]);
    await admin.end();
  });

  it("publica somente lojas aprovadas com tenants ativos", async () => {
    const { getPublicStoreMenu } = await import("@/modules/marketplace/service");
    const visible = await getPublicStoreMenu(`market-${run}`, `public-${run}`);
    const hidden = await getPublicStoreMenu(`pending-${run}`, `waiting-${run}`);
    expect(visible?.products.map((product) => product.id)).toEqual([ids.product]);
    expect(hidden).toBeNull();
  });

  it("permite ao tenant ler apenas os próprios produtos", async () => {
    const db = await import("@/db");
    const { categories, products } = await import("@/db/schema");
    const own = await db.withRls({ scope: "tenant", tenantId: ids.tenant, userId: randomUUID() }, (tx) => tx.select().from(products));
    expect(own.map((product) => product.id)).toContain(ids.product);
    const crossTenant = await db.withRls({ scope: "tenant", tenantId: ids.tenant, userId: randomUUID() }, (tx) =>
      tx.update(products).set({ name: "Alteração não autorizada" }).where(eq(products.storeId, ids.pendingStore)).returning(),
    );
    expect(crossTenant).toHaveLength(0);

    const { updateStoreSettings } = await import("@/modules/stores/service");
    await updateStoreSettings(tenantCtx, {
      storeName: "Loja atualizada", storeSlug: `public-${run}`, description: "Descrição da loja",
      phone: null, address: "Rua Um", city: "Campinas", state: "SP", postalCode: "13000-000",
      defaultCourierEarning: "10.00",
      deliveryFee: "4.50", minimumOrderAmount: "20.00", estimatedDeliveryMinutes: "40", acceptingOrders: true,
    }, { ip: null, userAgent: "vitest" });
    const savedStore = await admin.query(
      "select s.name, s.slug, ss.delivery_fee from stores s join store_settings ss on ss.store_id=s.id where s.id=$1",
      [ids.store],
    );
    expect(savedStore.rows[0]).toMatchObject({ name: "Loja atualizada", slug: `public-${run}`, delivery_fee: "4.50" });
    const activeCategory = await db.withRls({ scope: "tenant", tenantId: ids.tenant, userId: ids.tenantUser }, (tx) =>
      tx.select({ id: categories.id }).from(categories).where(eq(categories.id, ids.category)),
    );
    expect(activeCategory).toHaveLength(1);

    const { deleteProduct, listProducts, saveProduct } = await import("@/modules/catalog/service");
    const temporary = await saveProduct(tenantCtx, {
      id: null, categoryId: ids.category, name: "Produto temporário", slug: `temporario-${run}`,
      description: "", price: "3.25", preparationTimeMinutes: 20, imageUrl: null, isAvailable: false,
    }, { ip: null, userAgent: "vitest" });
    expect((await listProducts(tenantCtx)).products.map((product) => product.id)).toContain(temporary.id);
    await deleteProduct(tenantCtx, temporary.id, { ip: null, userAgent: "vitest" });
    expect((await listProducts(tenantCtx)).products.map((product) => product.id)).not.toContain(temporary.id);
  });

  it("permite a plataforma aprovar uma loja pendente com auditoria", async () => {
    const { reviewStore } = await import("@/modules/stores/service");
    await reviewStore(platformCtx, ids.pendingStore, "approved", { ip: null, userAgent: "vitest" });
    const { getPublicStoreMenu } = await import("@/modules/marketplace/service");
    const published = await getPublicStoreMenu(`pending-${run}`, `waiting-${run}`);
    expect(published?.store.status).toBe("approved");
    const { rows } = await admin.query("select action from audit_logs where store_id=$1", [ids.pendingStore]);
    expect(rows.map((row) => row.action)).toContain("store.approved");
  });

  it("registra cliente, cria sessão e isola endereços por usuário", async () => {
    const { registerCustomer, addCustomerAddress, listCustomerAddresses } = await import("@/modules/customers/service");
    const { validateCustomerSession } = await import("@/modules/customers/session");
    const email = `cliente-${run}@teste.com`;
    const meta = { ip: `192.0.2.${Math.floor(Math.random() * 200) + 1}`, userAgent: "vitest" };
    const created = await registerCustomer(
      { name: "Cliente Teste", email, phone: null, password: "senha-cliente-super-segura" },
      meta,
    );
    customerId = created.customer.id;
    ids.customerUser = created.customer.userId;
    customerTokens.push(created.token);
    const session = await validateCustomerSession(created.token);
    expect(session?.id).toBe(customerId);
    expect(session?.email).toBe(email);
    expect(session?.userId).toBe(ids.customerUser);

    const { loginCustomer } = await import("@/modules/customers/service");
    const loggedIn = await loginCustomer({ email, password: "senha-cliente-super-segura" }, meta);
    expect(loggedIn.ok).toBe(true);
    if (loggedIn.ok) {
      customerTokens.push(loggedIn.token);
      expect((await validateCustomerSession(loggedIn.token))?.id).toBe(customerId);
    }

    await addCustomerAddress(
      { id: customerId, userId: ids.customerUser },
      {
        label: "Casa", postalCode: "13000-000", street: "Rua Um", number: "10", complement: null,
        neighborhood: "Centro", city: "Campinas", state: "SP", reference: null, isDefault: true,
      },
      meta,
    );
    await addCustomerAddress(
      { id: customerId, userId: ids.customerUser },
      {
        label: "Trabalho", postalCode: "13000-001", street: "Rua Dois", number: "20", complement: null,
        neighborhood: "Centro", city: "Campinas", state: "SP", reference: null, isDefault: true,
      },
      meta,
    );
    const addresses = await listCustomerAddresses({ id: customerId, userId: ids.customerUser });
    expect(addresses).toHaveLength(2);
    expect(addresses.filter((address) => address.isDefault).map((address) => address.label)).toEqual(["Trabalho"]);
    const db = await import("@/db");
    const { customerAddresses } = await import("@/db/schema");
    const someoneElses = await db.withRls({ scope: "anonymous", userId: randomUUID() }, (tx) => tx.select().from(customerAddresses));
    expect(someoneElses).toHaveLength(0);
  });
});
