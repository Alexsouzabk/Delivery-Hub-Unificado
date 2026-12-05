import "dotenv/config";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AuthContext } from "@/lib/permissions";
import type { Permission } from "@/lib/permissions/catalog";

const hasDb = !!process.env.DATABASE_URL && !!process.env.DATABASE_ADMIN_URL;
const d = hasDb ? describe : describe.skip;

d("checkout, pedidos e cozinha", () => {
  const admin = new Pool({ connectionString: process.env.DATABASE_ADMIN_URL, max: 2 });
  const run = randomUUID().slice(0, 8);
  const ids = {
    tenantA: "",
    tenantB: "",
    storeA: "",
    storeB: "",
    productA: "",
    productB: "",
    customer: "",
    customerUser: "",
    tenantUserA: "",
    tenantUserB: "",
  };
  let ctxA: AuthContext;
  let ctxB: AuthContext;
  let addressId = "";
  const permissions = new Set<Permission>(["orders:read", "orders:update", "notifications:read", "finance:manage"]);

  beforeAll(async () => {
    const insertId = async (query: string, values: unknown[]) => (await admin.query(query, values)).rows[0].id as string;
    ids.tenantA = await insertId("insert into tenants(name,slug,status) values($1,$2,'active') returning id", ["Pedidos A", `orders-a-${run}`]);
    ids.tenantB = await insertId("insert into tenants(name,slug,status) values($1,$2,'active') returning id", ["Pedidos B", `orders-b-${run}`]);
    ids.storeA = await insertId("insert into stores(tenant_id,name,slug,status) values($1,$2,$3,'approved') returning id", [ids.tenantA, "Loja A", `store-a-${run}`]);
    ids.storeB = await insertId("insert into stores(tenant_id,name,slug,status) values($1,$2,$3,'approved') returning id", [ids.tenantB, "Loja B", `store-b-${run}`]);
    await admin.query(
      "insert into store_settings(tenant_id,store_id,delivery_fee,minimum_order_amount,estimated_delivery_minutes,accepting_orders) values($1,$2,3.50,10,30,true),($3,$4,4.00,7,35,true)",
      [ids.tenantA, ids.storeA, ids.tenantB, ids.storeB],
    );
    await admin.query(
      "insert into store_payment_settings(tenant_id,store_id,provider,pix_key,pix_key_type) values($1,$2,'pix_direct','loja-a@example.com','email'),($3,$4,'pix_direct','loja-b@example.com','email')",
      [ids.tenantA, ids.storeA, ids.tenantB, ids.storeB],
    );
    const categoryId = (await admin.query("select id from categories where slug='bebidas'")).rows[0].id as string;
    ids.productA = await insertId(
      "insert into products(tenant_id,store_id,category_id,name,slug,price) values($1,$2,$3,'Produto A',$4,12.50) returning id",
      [ids.tenantA, ids.storeA, categoryId, `product-a-${run}`],
    );
    ids.productB = await insertId(
      "insert into products(tenant_id,store_id,category_id,name,slug,price) values($1,$2,$3,'Produto B',$4,8.00) returning id",
      [ids.tenantB, ids.storeB, categoryId, `product-b-${run}`],
    );
    ids.customerUser = await insertId("insert into users(email,name,password_hash) values($1,'Cliente','x') returning id", [`customer-${run}@teste.com`]);
    ids.customer = await insertId("insert into customers(user_id,phone) values($1,'11999990000') returning id", [ids.customerUser]);
    addressId = await insertId(
      "insert into customer_addresses(customer_id,label,postal_code,street,number,neighborhood,city,state) values($1,'Casa','13000-000','Rua Um','10','Centro','Campinas','SP') returning id",
      [ids.customer],
    );
    ids.tenantUserA = await insertId("insert into users(email,name,password_hash) values($1,'Gerente A','x') returning id", [`manager-a-${run}@teste.com`]);
    ids.tenantUserB = await insertId("insert into users(email,name,password_hash) values($1,'Gerente B','x') returning id", [`manager-b-${run}@teste.com`]);
    ctxA = {
      userId: ids.tenantUserA, email: `manager-a-${run}@teste.com`, name: "Gerente A", scope: "tenant",
      tenantId: ids.tenantA, storeId: ids.storeA, roles: ["store_owner"], permissions,
    };
    ctxB = {
      userId: ids.tenantUserB, email: `manager-b-${run}@teste.com`, name: "Gerente B", scope: "tenant",
      tenantId: ids.tenantB, storeId: ids.storeB, roles: ["store_owner"], permissions,
    };
  });

  afterAll(async () => {
    const tenantIds = [ids.tenantA, ids.tenantB].filter(Boolean);
    if (tenantIds.length) {
      await admin.query("delete from audit_logs where tenant_id = any($1::uuid[])", [tenantIds]);
      await admin.query("delete from payment_transactions where tenant_id = any($1::uuid[])", [tenantIds]);
      await admin.query("delete from orders where tenant_id = any($1::uuid[])", [tenantIds]);
      await admin.query("delete from stores where tenant_id = any($1::uuid[])", [tenantIds]);
      await admin.query("delete from tenants where id = any($1::uuid[])", [tenantIds]);
    }
    const userIds = [ids.customerUser, ids.tenantUserA, ids.tenantUserB].filter(Boolean);
    if (ids.customer) await admin.query("delete from customers where id=$1", [ids.customer]);
    if (userIds.length) await admin.query("delete from users where id = any($1::uuid[])", [userIds]);
    await admin.end();
  });

  it("mantém pedidos invisíveis à loja até o pagamento ser confirmado", async () => {
    const { createCheckout, listCustomerOrders, listKdsOrders, listStoreNotifications } = await import("@/modules/orders/service");
    const checkoutKey = randomUUID();
    const customer = { id: ids.customer, userId: ids.customerUser, name: "Cliente", email: `customer-${run}@teste.com`, phone: "11999990000" };
    const input = {
      checkoutKey,
      addressId,
      paymentMethod: "pix_direct" as const,
      customerNote: "",
      items: [
        { tenantSlug: `orders-a-${run}`, storeSlug: `store-a-${run}`, productId: ids.productA, quantity: 1, expectedUnitPrice: "12.50", expectedDeliveryFee: "3.50", note: "" },
        { tenantSlug: `orders-b-${run}`, storeSlug: `store-b-${run}`, productId: ids.productB, quantity: 1, expectedUnitPrice: "8.00", expectedDeliveryFee: "4.00", note: "" },
      ],
    };
    const [created, duplicate] = await Promise.all([
      createCheckout(customer, input, { ip: null, userAgent: "vitest" }),
      createCheckout(customer, input, { ip: null, userAgent: "vitest" }),
    ]);
    expect(created).toHaveLength(2);
    expect(duplicate).toEqual(created);
    const [orderA, orderB] = created;
    if (!orderA || !orderB) throw new Error("O checkout não criou os dois pedidos esperados.");
    expect(orderA.id).not.toBe(orderB.id);
    expect(await createCheckout(customer, input, { ip: null, userAgent: "vitest" })).toEqual(created);

    const customerOrders = await listCustomerOrders(customer);
    expect(customerOrders).toHaveLength(2);
    expect(customerOrders.map((order) => order.paymentStatus)).toEqual(["pending", "pending"]);
    expect(customerOrders.map((order) => order.total).sort()).toEqual(["12.00", "16.00"]);
    expect(customerOrders.map((order) => order.storeName)).toContain("Loja A");
    expect(customerOrders.every((order) => order.items.length === 1)).toBe(true);

    expect(await listKdsOrders(ctxA)).toHaveLength(0);
    expect(await listStoreNotifications(ctxA)).toHaveLength(0);
    const transactions = await admin.query("select id,store_id from payment_transactions where order_id = any($1::uuid[])", [[orderA.id, orderB.id]]);
    for (const transaction of transactions.rows) {
      const { reconcilePayment } = await import("@/modules/payments/service");
      await reconcilePayment(transaction.store_id === ids.storeA ? ctxA : ctxB, {
        transactionId: transaction.id as string,
        status: "paid",
        externalReference: "",
      }, { ip: null, userAgent: "vitest" });
    }

    const kitchenA = await listKdsOrders(ctxA);
    expect(kitchenA).toHaveLength(1);
    const storeAOrder = created.find((order) => order.storeId === ids.storeA);
    const kitchenOrderA = kitchenA[0];
    if (!storeAOrder || !kitchenOrderA) throw new Error("O KDS não encontrou o pedido da loja A.");
    expect(kitchenOrderA.id).toBe(storeAOrder.id);
    expect(await listKdsOrders(ctxB)).toHaveLength(1);
    expect(await listStoreNotifications(ctxA)).toHaveLength(1);
  });

  it("rejeita preço adulterado e não cria nenhum pedido", async () => {
    const { createCheckout, listCustomerOrders } = await import("@/modules/orders/service");
    const customer = { id: ids.customer, userId: ids.customerUser, name: "Cliente", email: `customer-${run}@teste.com`, phone: null };
    const checkoutKey = randomUUID();
    await expect(createCheckout(customer, {
      checkoutKey,
      addressId,
      paymentMethod: "pix_direct",
      customerNote: "",
      items: [
        { tenantSlug: `orders-a-${run}`, storeSlug: `store-a-${run}`, productId: ids.productA, quantity: 1, expectedUnitPrice: "12.50", expectedDeliveryFee: "3.50", note: "" },
        { tenantSlug: `orders-b-${run}`, storeSlug: `store-b-${run}`, productId: ids.productB, quantity: 1, expectedUnitPrice: "0.01", expectedDeliveryFee: "4.00", note: "" },
      ],
    }, { ip: null, userAgent: "vitest" })).rejects.toThrow("O preço de Produto B mudou");
    expect((await listCustomerOrders(customer)).some((order) => order.checkoutKey === checkoutKey)).toBe(false);

    const forgedCheckoutKey = randomUUID();
    await expect(createCheckout(customer, {
      checkoutKey: forgedCheckoutKey,
      addressId,
      paymentMethod: "pix_direct",
      customerNote: "",
      items: [
        { tenantSlug: `orders-b-${run}`, storeSlug: `store-b-${run}`, productId: ids.productA, quantity: 1, expectedUnitPrice: "12.50", expectedDeliveryFee: "4.00", note: "" },
      ],
    }, { ip: null, userAgent: "vitest" })).rejects.toThrow("não estão mais disponíveis");
    expect((await listCustomerOrders(customer)).some((order) => order.checkoutKey === forgedCheckoutKey)).toBe(false);
  });

  it("valida transições no servidor, exige motivo para cancelar e registra histórico", async () => {
    const { createCheckout, listCustomerOrders, listKdsOrders, markCustomerNotificationRead, transitionOrder } = await import("@/modules/orders/service");
    const customer = { id: ids.customer, userId: ids.customerUser, name: "Cliente", email: `customer-${run}@teste.com`, phone: null };
    const [created] = await createCheckout(customer, {
      checkoutKey: randomUUID(),
      addressId,
      paymentMethod: "pix_direct",
      customerNote: "",
      items: [
        { tenantSlug: `orders-a-${run}`, storeSlug: `store-a-${run}`, productId: ids.productA, quantity: 1, expectedUnitPrice: "12.50", expectedDeliveryFee: "3.50", note: "" },
      ],
    }, { ip: null, userAgent: "vitest" });
    if (!created) throw new Error("O teste não criou o pedido.");

    const { deleteProduct } = await import("@/modules/catalog/service");
    const productManager = {
      ...ctxA,
      permissions: new Set<Permission>([...permissions, "products:manage"]),
    };
    await expect(deleteProduct(productManager, ids.productA, { ip: null, userAgent: "vitest" })).rejects.toThrow("não pode ser excluído");
    await expect(transitionOrder(ctxA, created.id, "ready", null, { ip: null, userAgent: "vitest" })).rejects.toThrow("Transição inválida");
    await expect(transitionOrder(ctxA, created.id, "confirmed", null, { ip: null, userAgent: "vitest" })).rejects.toThrow("só pode ser preparado depois");
    const transaction = await admin.query("select id from payment_transactions where order_id=$1", [created.id]);
    const { reconcilePayment } = await import("@/modules/payments/service");
    await reconcilePayment(ctxA, {
      transactionId: transaction.rows[0].id as string,
      status: "paid",
      externalReference: "",
    }, { ip: null, userAgent: "vitest" });
    await transitionOrder(ctxA, created.id, "confirmed", null, { ip: null, userAgent: "vitest" });
    await expect(transitionOrder(ctxA, created.id, "cancelled", null, { ip: null, userAgent: "vitest" })).rejects.toThrow("motivo de cancelamento");
    await transitionOrder(ctxA, created.id, "cancelled", "Cliente solicitou", { ip: null, userAgent: "vitest" });
    const remaining = await listKdsOrders(ctxA);
    expect(remaining.map((order) => order.id)).not.toContain(created.id);
    const history = await admin.query("select from_status,to_status,reason from order_status_history where order_id=$1 order by created_at", [created.id]);
    expect(history.rows.map((row) => row.to_status)).toEqual(["received", "confirmed", "cancelled"]);
    expect(history.rows[2].reason).toBe("Cliente solicitou");
    const customerOrders = await listCustomerOrders(customer);
    const customerOrder = customerOrders.find((order) => order.id === created.id);
    const customerNotification = customerOrder?.notifications.find((notification) => notification.body.includes("Cliente solicitou"));
    expect(customerNotification).toBeDefined();
    if (!customerNotification) throw new Error("A notificação do cancelamento não foi criada.");
    await markCustomerNotificationRead(customer, customerNotification.id);
    const refreshedOrder = (await listCustomerOrders(customer)).find((order) => order.id === created.id);
    expect(refreshedOrder?.notifications.find((notification) => notification.id === customerNotification.id)?.readAt).toBeInstanceOf(Date);
  });

  it("recusa um endereço pertencente a outro cliente", async () => {
    const { createCheckout } = await import("@/modules/orders/service");
    const otherCustomer = await admin.query("insert into users(email,name,password_hash) values($1,'Outro','x') returning id", [`other-${run}@teste.com`]);
    const otherUserId = otherCustomer.rows[0].id as string;
    const otherProfile = await admin.query("insert into customers(user_id) values($1) returning id", [otherUserId]);
    const customer = { id: ids.customer, userId: ids.customerUser, name: "Cliente", email: `customer-${run}@teste.com`, phone: null };
    try {
      await expect(createCheckout(customer, {
        checkoutKey: randomUUID(),
        addressId: (await admin.query("insert into customer_addresses(customer_id,label,postal_code,street,number,neighborhood,city,state) values($1,'Casa','13000-000','Rua Dois','20','Centro','Campinas','SP') returning id", [otherProfile.rows[0].id])).rows[0].id as string,
        paymentMethod: "pix_direct",
        customerNote: "",
        items: [
          { tenantSlug: `orders-a-${run}`, storeSlug: `store-a-${run}`, productId: ids.productA, quantity: 1, expectedUnitPrice: "12.50", expectedDeliveryFee: "3.50", note: "" },
        ],
      }, { ip: null, userAgent: "vitest" })).rejects.toThrow("endereço válido");
    } finally {
      await admin.query("delete from users where id=$1", [otherUserId]);
    }
  });
});
