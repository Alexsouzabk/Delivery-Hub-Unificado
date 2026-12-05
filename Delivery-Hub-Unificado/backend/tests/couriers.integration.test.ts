import "dotenv/config";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AuthContext } from "@/lib/permissions";
import type { Permission } from "@/lib/permissions/catalog";

const hasDb = !!process.env.DATABASE_URL && !!process.env.DATABASE_ADMIN_URL;
const d = hasDb ? describe : describe.skip;

d("motoboys e corridas", () => {
  const admin = new Pool({ connectionString: process.env.DATABASE_ADMIN_URL, max: 2 });
  const run = randomUUID().slice(0, 8);
  const ids = {
    tenant: "",
    store: "",
    manager: "",
    customerUser: "",
    customer: "",
    order: "",
    lockedOrder: "",
    courier: "",
    courierUser: "",
    otherCourier: "",
    otherCourierUser: "",
  };
  const permissions = new Set<Permission>(["couriers:manage", "courier:read", "courier:availability", "courier:deliver"]);
  const meta = { ip: null, userAgent: "vitest" };
  let managerCtx: AuthContext;
  let courierCtx: AuthContext;
  let otherCourierCtx: AuthContext;
  let firstConfirmationCode = "";

  const customerCodeNotices = (orderId: string) => admin.query(
    "select body from notifications where order_id=$1 and title='Código de confirmação da entrega'",
    [orderId],
  );
  const customerCodeFor = async (orderId: string) => {
    const { rows } = await customerCodeNotices(orderId);
    expect(rows).toHaveLength(1);
    const code = /código de entrega é (\d{5})/.exec(rows[0].body as string)?.[1];
    if (!code) throw new Error("Código de entrega não encontrado na notificação.");
    return code;
  };
  const wrongCode = (code: string) => (code === "00000" ? "11111" : "00000");

  beforeAll(async () => {
    const insertId = async (query: string, values: unknown[]) => (await admin.query(query, values)).rows[0].id as string;
    ids.tenant = await insertId("insert into tenants(name,slug,status) values($1,$2,'active') returning id", ["Courier Teste", `courier-${run}`]);
    ids.store = await insertId("insert into stores(tenant_id,name,slug,status) values($1,$2,$3,'approved') returning id", [ids.tenant, "Loja Motoboy", `courier-store-${run}`]);
    ids.manager = await insertId("insert into users(email,name,password_hash) values($1,'Gerente Motoboy','x') returning id", [`courier-manager-${run}@teste.com`]);
    ids.customerUser = await insertId("insert into users(email,name,password_hash) values($1,'Cliente Teste','x') returning id", [`courier-customer-${run}@teste.com`]);
    ids.customer = await insertId("insert into customers(user_id,phone) values($1,'11999990000') returning id", [ids.customerUser]);
    const order = async (number: string) => insertId(
      `insert into orders(
        tenant_id,store_id,store_name,customer_id,customer_user_id,checkout_key,public_number,status,
        customer_name,customer_phone,delivery_address,subtotal,delivery_fee,total,estimated_delivery_minutes,payment_status
      ) values($1,$2,'Loja Motoboy',$3,$4,$5,$6,'awaiting_courier','Cliente Teste','11999990000',
        '{"label":"Casa","postalCode":"01000-000","street":"Rua de Teste","number":"10","complement":null,"neighborhood":"Centro","city":"São Paulo","state":"SP","reference":null}',
        20.00,0.00,20.00,45,'paid') returning id`,
      [ids.tenant, ids.store, ids.customer, ids.customerUser, randomUUID(), number],
    );
    ids.order = await order(`DH-${run}-1`);
    ids.lockedOrder = await order(`DH-${run}-2`);
    managerCtx = {
      userId: ids.manager,
      email: `courier-manager-${run}@teste.com`,
      name: "Gerente Motoboy",
      scope: "tenant",
      tenantId: ids.tenant,
      storeId: ids.store,
      roles: ["store_owner"],
      permissions,
    };
    const { createCourier } = await import("@/modules/couriers/service");
    const first = await createCourier(managerCtx, {
      name: "Entregador Um",
      email: `courier-one-${run}@teste.com`,
      phone: "11999990001",
      password: "SenhaInicialSegura123!",
      type: "own",
    }, meta);
    ids.courier = first.id;
    ids.courierUser = (await admin.query("select user_id from couriers where id=$1", [ids.courier])).rows[0].user_id as string;
    const second = await createCourier(managerCtx, {
      name: "Entregador Dois",
      email: `courier-two-${run}@teste.com`,
      phone: "11999990002",
      password: "SenhaInicialSegura123!",
      type: "third_party",
    }, meta);
    ids.otherCourier = second.id;
    ids.otherCourierUser = (await admin.query("select user_id from couriers where id=$1", [ids.otherCourier])).rows[0].user_id as string;
    const courierPermissions = new Set<Permission>(["courier:read", "courier:availability", "courier:deliver"]);
    courierCtx = {
      userId: ids.courierUser,
      email: `courier-one-${run}@teste.com`,
      name: "Entregador Um",
      scope: "tenant",
      tenantId: ids.tenant,
      storeId: ids.store,
      roles: ["courier_own"],
      permissions: courierPermissions,
    };
    otherCourierCtx = {
      userId: ids.otherCourierUser,
      email: `courier-two-${run}@teste.com`,
      name: "Entregador Dois",
      scope: "tenant",
      tenantId: ids.tenant,
      storeId: ids.store,
      roles: ["courier_third_party"],
      permissions: courierPermissions,
    };
  });

  afterAll(async () => {
    if (ids.store) {
      await admin.query("delete from audit_logs where store_id=$1", [ids.store]);
      await admin.query("delete from payment_transactions where store_id=$1", [ids.store]);
      await admin.query("delete from delivery_jobs where store_id=$1", [ids.store]);
      await admin.query("delete from orders where store_id=$1", [ids.store]);
      await admin.query("delete from couriers where store_id=$1", [ids.store]);
      await admin.query("delete from user_roles where tenant_id=$1", [ids.tenant]);
      await admin.query("delete from stores where id=$1", [ids.store]);
      await admin.query("delete from tenants where id=$1", [ids.tenant]);
    }
    if (ids.customer) await admin.query("delete from customers where id=$1", [ids.customer]);
    const userIds = [ids.manager, ids.customerUser, ids.courierUser, ids.otherCourierUser].filter(Boolean);
    if (userIds.length) await admin.query("delete from users where id=any($1::uuid[])", [userIds]);
    await admin.end();
  });

  it("exige documentos aprovados e limita corridas/documentos ao motoboy vinculado", async () => {
    const { withRls } = await import("@/db");
    const { courierDocuments, couriers, deliveryJobs } = await import("@/db/schema");
    const { eq } = await import("drizzle-orm");
    const { reviewCourierDocument, setCourierAvailability, submitCourierDocument } = await import("@/modules/couriers/service");
    await expect(setCourierAvailability(courierCtx, { isOnline: true }, meta)).rejects.toThrow("documento de identidade");

    const future = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    for (const [documentType, expiresAt] of [
      ["identity", ""],
      ["driver_license", future],
      ["vehicle", future],
    ] as const) {
      const document = await submitCourierDocument(courierCtx, {
        documentType,
        documentReference: `${documentType}-${run}`,
        expiresAt,
      }, meta);
      await reviewCourierDocument(managerCtx, {
        documentId: document.id,
        status: "approved",
        reviewNote: "",
      }, meta);
    }
    await expect(setCourierAvailability(courierCtx, { isOnline: true }, meta)).resolves.toBeUndefined();
    const otherDocuments = await withRls({ scope: "tenant", tenantId: ids.tenant, userId: ids.otherCourierUser }, (tx) =>
      tx.select().from(courierDocuments).where(eq(courierDocuments.courierId, ids.courier)),
    );
    const otherCourierRows = await withRls({ scope: "tenant", tenantId: ids.tenant, userId: ids.otherCourierUser }, (tx) =>
      tx.select().from(couriers).where(eq(couriers.id, ids.courier)),
    );
    expect(otherDocuments).toHaveLength(0);
    expect(otherCourierRows).toHaveLength(0);

    const { setCourierAvailability: setOtherAvailability } = await import("@/modules/couriers/service");
    for (const [documentType, expiresAt] of [
      ["identity", ""],
      ["driver_license", future],
      ["vehicle", future],
    ] as const) {
      const document = await submitCourierDocument(otherCourierCtx, {
        documentType,
        documentReference: `other-${documentType}-${run}`,
        expiresAt,
      }, meta);
      await reviewCourierDocument(managerCtx, {
        documentId: document.id,
        status: "approved",
        reviewNote: "",
      }, meta);
    }
    await setOtherAvailability(otherCourierCtx, { isOnline: true }, meta);

    const { dispatchDelivery, getCourierManagementData } = await import("@/modules/couriers/service");
    const offered = await dispatchDelivery(managerCtx, {
      targetType: "order",
      targetId: ids.order,
      courierId: ids.courier,
    }, meta);
    expect(offered.confirmationCode).toBeNull();
    const customerNotice = await admin.query(
      "select body from notifications where order_id=$1 and recipient_user_id=$2 and title='Código de confirmação da entrega'",
      [ids.order, ids.customerUser],
    );
    expect(customerNotice.rows).toHaveLength(0);
    const storedHash = (await admin.query("select confirmation_code_hash from delivery_jobs where id=$1", [offered.id])).rows[0].confirmation_code_hash;
    expect(storedHash).toBeNull();
    const otherJobs = await withRls({ scope: "tenant", tenantId: ids.tenant, userId: ids.otherCourierUser }, (tx) =>
      tx.select().from(deliveryJobs).where(eq(deliveryJobs.id, offered.id)),
    );
    expect(otherJobs).toHaveLength(0);
    const management = await getCourierManagementData(managerCtx);
    expect(management.jobs.some((row) => row.job.id === offered.id)).toBe(true);
    expect(management.readyOrders.some((order) => order.id === ids.order)).toBe(false);
    expect(JSON.stringify(management.jobs)).not.toContain("confirmationCodeHash");
  });

  it("atualiza o pedido em cada etapa, exige código e registra tentativas sem concluir após bloqueio", async () => {
    const { dispatchDelivery, performCourierJobAction, getCourierPageData } = await import("@/modules/couriers/service");
    const firstOffer = (await admin.query("select id, confirmation_code_hash from delivery_jobs where order_id=$1", [ids.order])).rows[0];
    const firstJobId = firstOffer.id as string;
    expect(firstOffer.confirmation_code_hash).toBeNull();

    await performCourierJobAction(courierCtx, { jobId: firstJobId, action: "accept", confirmationCode: "", recipientName: "" }, meta);
    expect((await customerCodeNotices(ids.order)).rows).toHaveLength(0);
    await performCourierJobAction(courierCtx, { jobId: firstJobId, action: "pickup", confirmationCode: "", recipientName: "" }, meta);
    firstConfirmationCode = await customerCodeFor(ids.order);
    expect(firstConfirmationCode).toMatch(/^\d{5}$/);
    const storedHash = (await admin.query("select confirmation_code_hash from delivery_jobs where id=$1", [firstJobId])).rows[0].confirmation_code_hash as string;
    expect(storedHash).toBeTruthy();
    expect(storedHash).not.toContain(firstConfirmationCode);
    await performCourierJobAction(courierCtx, { jobId: firstJobId, action: "transit", confirmationCode: "", recipientName: "" }, meta);
    await expect(performCourierJobAction(courierCtx, {
      jobId: firstJobId,
      action: "deliver",
      confirmationCode: wrongCode(firstConfirmationCode),
      recipientName: "Recebedor Teste",
    }, meta)).rejects.toThrow("Código incorreto");
    expect((await admin.query("select confirmation_code_attempts from delivery_jobs where id=$1", [firstJobId])).rows[0].confirmation_code_attempts).toBe(1);
    await performCourierJobAction(courierCtx, {
      jobId: firstJobId,
      action: "deliver",
      confirmationCode: firstConfirmationCode,
      recipientName: "Recebedor Teste",
    }, meta);

    const { setCourierAvailability } = await import("@/modules/couriers/service");
    await setCourierAvailability(courierCtx, { isOnline: true }, meta);
    const secondOffer = await dispatchDelivery(managerCtx, {
      targetType: "order",
      targetId: ids.lockedOrder,
      courierId: ids.otherCourier,
    }, meta);
    await performCourierJobAction(otherCourierCtx, { jobId: secondOffer.id, action: "accept", confirmationCode: "", recipientName: "" }, meta);
    await performCourierJobAction(otherCourierCtx, { jobId: secondOffer.id, action: "pickup", confirmationCode: "", recipientName: "" }, meta);
    const secondConfirmationCode = await customerCodeFor(ids.lockedOrder);
    await performCourierJobAction(otherCourierCtx, { jobId: secondOffer.id, action: "transit", confirmationCode: "", recipientName: "" }, meta);
    for (let attempt = 0; attempt < 5; attempt++) {
      await expect(performCourierJobAction(otherCourierCtx, {
        jobId: secondOffer.id,
        action: "deliver",
        confirmationCode: wrongCode(secondConfirmationCode),
        recipientName: "Recebedor Teste",
      }, meta)).rejects.toThrow();
    }
    await expect(performCourierJobAction(otherCourierCtx, {
      jobId: secondOffer.id,
      action: "deliver",
      confirmationCode: secondConfirmationCode,
      recipientName: "Recebedor Teste",
    }, meta)).rejects.toThrow("bloqueado");
    const locked = (await admin.query("select status,confirmation_code_attempts,confirmation_code_locked_at from delivery_jobs where id=$1", [secondOffer.id])).rows[0];
    expect(locked.status).toBe("in_transit");
    expect(locked.confirmation_code_attempts).toBe(5);
    expect(locked.confirmation_code_locked_at).toBeTruthy();
    expect((await admin.query("select status from orders where id=$1", [ids.lockedOrder])).rows[0].status).toBe("in_transit");

    const pageData = await getCourierPageData(courierCtx);
    expect(pageData.earnings.total).toBe("3.00");
    expect(JSON.stringify(pageData)).not.toContain("confirmationCodeHash");
    expect((await admin.query("select count(*)::int as count from order_status_history where order_id=$1", [ids.order])).rows[0].count).toBe(3);
  });

  it("conclui a entrega correta e mantém os ganhos como registro, não como pagamento", async () => {
    const { getCourierPageData } = await import("@/modules/couriers/service");
    const row = (await admin.query("select id, confirmation_code_hash from delivery_jobs where order_id=$1", [ids.order])).rows[0];
    const jobId = row.id as string;
    const order = (await admin.query("select status from orders where id=$1", [ids.order])).rows[0];
    const job = (await admin.query("select status,earning_amount,recipient_name,delivered_at from delivery_jobs where id=$1", [jobId])).rows[0];
    expect(order.status).toBe("delivered");
    expect(job).toMatchObject({ status: "delivered", earning_amount: "3.00", recipient_name: "Recebedor Teste" });
    expect(job.delivered_at).toBeTruthy();
    const data = await getCourierPageData(courierCtx);
    expect(data.earnings).toEqual({ total: "3.00", completed: 1 });
  });

  it("API REST: cliente vê o código só após a retirada; loja e entregador nunca veem", async () => {
    const { setCourierAvailability, dispatchDelivery } = await import("@/modules/couriers/service");
    const entregador = await import("@/modules/rest/entregador");
    const cliente = await import("@/modules/rest/cliente");
    const lojista = await import("@/modules/rest/lojista");
    const orderId = (await admin.query(
      `insert into orders(
        tenant_id,store_id,store_name,customer_id,customer_user_id,checkout_key,public_number,status,
        customer_name,customer_phone,delivery_address,subtotal,delivery_fee,total,estimated_delivery_minutes,payment_status
      ) values($1,$2,'Loja Motoboy',$3,$4,$5,$6,'awaiting_courier','Cliente Teste','11999990000',
        '{"label":"Casa","postalCode":"01000-000","street":"Rua de Teste","number":"10","complement":null,"neighborhood":"Centro","city":"São Paulo","state":"SP","reference":null}',
        20.00,0.00,20.00,45,'paid') returning id`,
      [ids.tenant, ids.store, ids.customer, ids.customerUser, randomUUID(), `DH-${run}-3`],
    )).rows[0].id as string;
    const clienteCtx = { id: ids.customer, userId: ids.customerUser, name: "Cliente Teste", email: `courier-customer-${run}@teste.com`, phone: "11999990000" };

    await setCourierAvailability(courierCtx, { isOnline: true }, meta);
    const oferta = await dispatchDelivery(managerCtx, { targetType: "order", targetId: orderId, courierId: ids.courier }, meta);
    expect((await entregador.disponiveis(courierCtx)).map((e) => e.id)).toContain(oferta.id);
    expect((await cliente.acompanhamento(clienteCtx, orderId)).codigoEntrega).toBeNull();

    expect((await entregador.aceitar(courierCtx, oferta.id, meta)).status).toBe("aceita");
    const coletando = await entregador.avancar(courierCtx, oferta.id, "coletando", meta);
    expect(coletando.status).toBe("coletando");

    const acompanhamento = await cliente.acompanhamento(clienteCtx, orderId);
    const codigo = await customerCodeFor(orderId);
    expect(acompanhamento.codigoEntrega).toBe(codigo);
    expect(acompanhamento.status).toBe("saiu_entrega");
    expect(acompanhamento.entregador?.nome).toBe("Entregador Um");
    expect(JSON.stringify(coletando)).not.toContain(codigo);
    expect(JSON.stringify(await entregador.atual(courierCtx))).not.toContain(codigo);
    expect(JSON.stringify(await lojista.listarPedidos({ ...managerCtx, permissions: new Set<Permission>([...permissions, "orders:read"]) }, "", "", [orderId]))).not.toContain(codigo);

    await entregador.avancar(courierCtx, oferta.id, "entregando", meta);
    await expect(entregador.concluir(courierCtx, oferta.id, wrongCode(codigo), meta)).rejects.toThrow();
    expect((await entregador.concluir(courierCtx, oferta.id, codigo, meta)).status).toBe("concluida");
    expect((await cliente.acompanhamento(clienteCtx, orderId)).codigoEntrega).toBeNull();
    expect((await cliente.meusPedidos(clienteCtx)).find((p) => p.id === orderId)?.status).toBe("entregue");
    expect((await entregador.historico(courierCtx)).map((e) => e.id)).toContain(oferta.id);
  });
});

