import "dotenv/config";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AuthContext } from "@/lib/permissions";
import type { Permission } from "@/lib/permissions/catalog";

const hasDb = !!process.env.DATABASE_URL && !!process.env.DATABASE_ADMIN_URL;
const d = hasDb ? describe : describe.skip;

d("PDV, caixa e estoque", () => {
  const admin = new Pool({ connectionString: process.env.DATABASE_ADMIN_URL, max: 2 });
  const run = randomUUID().slice(0, 8);
  const ids = { tenant: "", store: "", product: "", user: "", register: "", employee: "", tenantB: "", storeB: "", userB: "" };
  let ctx: AuthContext;
  let ctxB: AuthContext;
  const permissions = new Set<Permission>([
    "orders:read", "orders:update", "pos:read", "pos:operate", "pos:cancel", "cash:manage", "inventory:manage",
    "finance:manage", "employees:manage",
  ]);
  const meta = { ip: null, userAgent: "vitest" };

  beforeAll(async () => {
    const insertId = async (query: string, values: unknown[]) => (await admin.query(query, values)).rows[0].id as string;
    ids.tenant = await insertId("insert into tenants(name,slug,status) values($1,$2,'active') returning id", ["ERP Teste", `erp-${run}`]);
    ids.store = await insertId("insert into stores(tenant_id,name,slug,status) values($1,$2,$3,'approved') returning id", [ids.tenant, "Loja ERP", `erp-store-${run}`]);
    ids.tenantB = await insertId("insert into tenants(name,slug,status) values($1,$2,'active') returning id", ["ERP Outro", `erp-other-${run}`]);
    ids.storeB = await insertId("insert into stores(tenant_id,name,slug,status) values($1,$2,$3,'approved') returning id", [ids.tenantB, "Outra Loja", `erp-other-store-${run}`]);
    await admin.query("insert into store_settings(tenant_id,store_id,delivery_fee,accepting_orders) values($1,$2,4.00,true)", [ids.tenant, ids.store]);
    const categoryId = (await admin.query("select id from categories where slug='bebidas'")).rows[0].id as string;
    ids.product = await insertId(
      "insert into products(tenant_id,store_id,category_id,name,slug,price) values($1,$2,$3,'Produto ERP',$4,12.50) returning id",
      [ids.tenant, ids.store, categoryId, `erp-product-${run}`],
    );
    ids.user = await insertId("insert into users(email,name,password_hash) values($1,'Operador ERP','x') returning id", [`erp-user-${run}@teste.com`]);
    ids.userB = await insertId("insert into users(email,name,password_hash) values($1,'Operador Outro','x') returning id", [`erp-user-b-${run}@teste.com`]);
    ids.register = await insertId(
      "insert into cash_registers(tenant_id,store_id,operator_user_id,opening_cash) values($1,$2,$3,100.00) returning id",
      [ids.tenant, ids.store, ids.user],
    );
    await admin.query(
      "insert into inventory(tenant_id,store_id,product_id,quantity,minimum_quantity) values($1,$2,$3,5,1)",
      [ids.tenant, ids.store, ids.product],
    );
    ctx = {
      userId: ids.user,
      email: `erp-user-${run}@teste.com`,
      name: "Operador ERP",
      scope: "tenant",
      tenantId: ids.tenant,
      storeId: ids.store,
      roles: ["store_owner"],
      permissions,
    };
    ctxB = {
      userId: ids.userB,
      email: `erp-user-b-${run}@teste.com`,
      name: "Operador Outro",
      scope: "tenant",
      tenantId: ids.tenantB,
      storeId: ids.storeB,
      roles: ["store_owner"],
      permissions,
    };
  });

  afterAll(async () => {
    if (ids.store) {
      await admin.query("delete from audit_logs where store_id=$1", [ids.store]);
      await admin.query("delete from payment_transactions where store_id=$1", [ids.store]);
      await admin.query("delete from store_payment_settings where store_id=$1", [ids.store]);
      await admin.query("delete from cash_movements where store_id=$1", [ids.store]);
      await admin.query("delete from inventory_movements where store_id=$1", [ids.store]);
      await admin.query("delete from pos_sales where store_id=$1", [ids.store]);
      await admin.query("delete from financial_entries where store_id=$1", [ids.store]);
      await admin.query("delete from inventory where store_id=$1", [ids.store]);
      await admin.query("delete from cash_registers where store_id=$1", [ids.store]);
      await admin.query("delete from user_roles where store_id=$1", [ids.store]);
      await admin.query("delete from stores where id=$1", [ids.store]);
      await admin.query("delete from tenants where id=$1", [ids.tenant]);
    }
    if (ids.storeB) {
      await admin.query("delete from stores where id=$1", [ids.storeB]);
      await admin.query("delete from tenants where id=$1", [ids.tenantB]);
    }
    const userIds = [ids.user, ids.employee, ids.userB].filter(Boolean);
    if (userIds.length) await admin.query("delete from users where id=any($1::uuid[])", [userIds]);
    await admin.end();
  });

  it("registra dinheiro, baixa o estoque atomicamente e torna o cancelamento auditável", async () => {
    const { createPosSale, listPosKdsOrders, transitionPosKitchenStatus } = await import("@/modules/erp/service");
    const saleKey = randomUUID();
    const input = {
      saleKey,
      saleType: "pickup" as const,
      customerName: "Cliente Balcão",
      customerPhone: "",
      deliveryAddress: "",
      notes: "",
      cashReceived: "20.00",
      items: [{ productId: ids.product, quantity: 1, note: "" }],
    };
    const sale = await createPosSale(ctx, input, meta);
    const replay = await createPosSale(ctx, input, meta);
    expect(replay.publicNumber).toBe(sale.publicNumber);
    expect(replay.replayed).toBe(true);

    const storedSale = (await admin.query("select id,public_number,total,change_given,kitchen_status from pos_sales where public_number=$1", [sale.publicNumber])).rows[0];
    expect(storedSale.total).toBe("12.50");
    expect(storedSale.change_given).toBe("7.50");
    expect(storedSale.kitchen_status).toBe("received");
    expect((await admin.query("select quantity from inventory where product_id=$1", [ids.product])).rows[0].quantity).toBe("4.000");
    expect(await listPosKdsOrders(ctx)).toHaveLength(1);
    expect(await listPosKdsOrders(ctxB)).toHaveLength(0);

    await transitionPosKitchenStatus(ctx, storedSale.id as string, "cancelled", "Cliente desistiu", meta);
    expect((await admin.query("select status,kitchen_status,cancellation_reason from pos_sales where id=$1", [storedSale.id])).rows[0]).toMatchObject({
      status: "cancelled",
      kitchen_status: "cancelled",
      cancellation_reason: "Cliente desistiu",
    });
    expect((await admin.query("select quantity from inventory where product_id=$1", [ids.product])).rows[0].quantity).toBe("5.000");
    const movements = await admin.query("select kind,amount from cash_movements where sale_id=$1 order by kind", [storedSale.id]);
    expect(movements.rows).toEqual([
      { kind: "sale", amount: "12.50" },
      { kind: "sale_reversal", amount: "12.50" },
    ]);
    expect((await admin.query("select count(*)::int as count from pos_sale_status_history where sale_id=$1", [storedSale.id])).rows[0].count).toBe(2);
    expect((await admin.query("select count(*)::int as count from audit_logs where entity_id=$1", [storedSale.id])).rows[0].count).toBe(2);
    expect(await listPosKdsOrders(ctx)).toHaveLength(0);
  });

  it("recusa pagamento insuficiente sem gravar venda ou baixar estoque", async () => {
    const { createPosSale } = await import("@/modules/erp/service");
    await expect(createPosSale(ctx, {
      saleKey: randomUUID(),
      saleType: "onsite",
      customerName: "",
      customerPhone: "",
      deliveryAddress: "",
      notes: "",
      cashReceived: "1.00",
      items: [{ productId: ids.product, quantity: 1, note: "" }],
    }, meta)).rejects.toThrow("não cobre o total");
    expect((await admin.query("select quantity from inventory where product_id=$1", [ids.product])).rows[0].quantity).toBe("5.000");
    expect((await admin.query("select count(*)::int as count from pos_sales where store_id=$1", [ids.store])).rows[0].count).toBe(1);
  });

  it("aplica a taxa de delivery configurada e calcula diferença negativa no fechamento", async () => {
    const { closeCashRegister, createFinancialEntry, createPosSale, recordInventoryMovement, settleFinancialEntry } = await import("@/modules/erp/service");
    const sale = await createPosSale(ctx, {
      saleKey: randomUUID(),
      saleType: "delivery",
      customerName: "Cliente Delivery",
      customerPhone: "11999990000",
      deliveryAddress: "Rua de Teste, 10",
      notes: "",
      cashReceived: "20.00",
      items: [{ productId: ids.product, quantity: 1, note: "" }],
    }, meta);
    const stored = (await admin.query("select total,delivery_fee,change_given from pos_sales where public_number=$1", [sale.publicNumber])).rows[0];
    expect(stored).toEqual({ total: "16.50", delivery_fee: "4.00", change_given: "3.50" });
    await recordInventoryMovement(ctx, {
      productId: ids.product,
      kind: "entry",
      quantity: "2",
      minimumQuantity: "1",
      reason: "Reposição de teste",
    }, meta);
    expect((await admin.query("select quantity from inventory where product_id=$1", [ids.product])).rows[0].quantity).toBe("6.000");

    await createFinancialEntry(ctx, { entryType: "payable", title: "Despesa em dinheiro", amount: "5.00", dueDate: "", notes: "" }, meta);
    const payableId = (await admin.query("select id from financial_entries where store_id=$1 and title='Despesa em dinheiro'", [ids.store])).rows[0].id as string;
    await settleFinancialEntry(ctx, { entryId: payableId, method: "cash" }, meta);
    await createFinancialEntry(ctx, { entryType: "receivable", title: "Receita manual", amount: "3.00", dueDate: "", notes: "" }, meta);
    const receivableId = (await admin.query("select id from financial_entries where store_id=$1 and title='Receita manual'", [ids.store])).rows[0].id as string;
    await settleFinancialEntry(ctx, { entryId: receivableId, method: "manual" }, meta);
    expect((await admin.query("select count(*)::int as count from cash_movements where financial_entry_id=$1", [receivableId])).rows[0].count).toBe(0);

    const closing = await closeCashRegister(ctx, { closingCounted: "111.00" }, meta);
    expect(closing).toEqual({ expected: "111.50", counted: "111.00", difference: "-0.50" });
  });

  it("cria funcionário com papel da loja e permite desativar/reativar o acesso", async () => {
    const { createEmployee, listEmployees, setEmployeeStatus } = await import("@/modules/erp/service");
    const created = await createEmployee(ctx, {
      name: "Estoquista Teste",
      email: `stock-${run}@teste.com`,
      password: "senha-inicial-segura-123",
      roleKey: "store_stockkeeper",
    }, meta);
    ids.employee = created.id;
    expect((await listEmployees(ctx)).employees.some((employee) => employee.userId === created.id && employee.roleKey === "store_stockkeeper")).toBe(true);
    await setEmployeeStatus(ctx, { userId: created.id, status: "disabled" }, meta);
    expect((await listEmployees(ctx)).employees.find((employee) => employee.userId === created.id)?.status).toBe("disabled");
    await setEmployeeStatus(ctx, { userId: created.id, status: "active" }, meta);
    expect((await listEmployees(ctx)).employees.find((employee) => employee.userId === created.id)?.status).toBe("active");
  });
});
