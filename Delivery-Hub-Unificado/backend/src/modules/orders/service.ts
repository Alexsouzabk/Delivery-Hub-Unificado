import "server-only";
import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { withRls } from "@/db";
import { customerAddresses, notifications, orderItems, orderStatusHistory, orders, paymentTransactions, products, storePaymentSettings, storeSettings, stores, tenants } from "@/db/schema";
import { ConflictError, NotFoundError, pgErrorCode } from "@/lib/errors";
import { requirePermission, requireTenantId, type AuthContext } from "@/lib/permissions";
import { recordAudit, type RequestMeta } from "@/modules/audit/service";
import { autoDispatchPreparingOrders } from "@/modules/couriers/service";
import type { CheckoutInput } from "./schemas";

type CustomerContext = {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone: string | null;
};

function toCents(value: string) {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) throw new Error("Valor monetário inválido no banco de dados.");
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

function fromCents(cents: number) {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

function newPublicNumber() {
  return `DH-${randomBytes(4).toString("hex").toUpperCase()}`;
}

async function findExistingCheckout(customer: CustomerContext, checkoutKey: string) {
  return withRls({ scope: "anonymous", userId: customer.userId }, (tx) =>
    tx
      .select({ id: orders.id, publicNumber: orders.publicNumber, storeId: orders.storeId })
      .from(orders)
      .where(and(eq(orders.customerUserId, customer.userId), eq(orders.checkoutKey, checkoutKey)))
      .orderBy(asc(orders.storeId)),
  );
}

export async function createCheckout(customer: CustomerContext, input: CheckoutInput, meta: RequestMeta) {
  const existing = await findExistingCheckout(customer, input.checkoutKey);
  if (existing.length) return existing;

  const grouped = new Map<string, CheckoutInput["items"]>();
  for (const item of input.items) {
    const key = `${item.tenantSlug}/${item.storeSlug}`;
    grouped.set(key, [...(grouped.get(key) ?? []), item]);
  }
  if (grouped.size > 20) throw new ConflictError("A sacola pode conter itens de até 20 lojas por vez.");

  try {
    return await withRls({ scope: "anonymous", userId: customer.userId }, async (tx) => {
      const [address] = await tx
        .select({
          label: customerAddresses.label,
          postalCode: customerAddresses.postalCode,
          street: customerAddresses.street,
          number: customerAddresses.number,
          complement: customerAddresses.complement,
          neighborhood: customerAddresses.neighborhood,
          city: customerAddresses.city,
          state: customerAddresses.state,
          reference: customerAddresses.reference,
        })
        .from(customerAddresses)
        .where(and(eq(customerAddresses.id, input.addressId), eq(customerAddresses.customerId, customer.id)))
        .limit(1);
      if (!address) throw new NotFoundError("Selecione um endereço válido da sua conta.");

      const created: { id: string; publicNumber: string; storeId: string }[] = [];
      for (const [storeKey, lines] of grouped) {
        const firstLine = lines[0];
        if (!firstLine) throw new ConflictError("A sacola contém uma loja sem produtos.");
        const [store] = await tx
          .select({
            id: stores.id,
            tenantId: stores.tenantId,
            tenantSlug: tenants.slug,
            storeSlug: stores.slug,
            name: stores.name,
            deliveryFee: storeSettings.deliveryFee,
            minimumOrderAmount: storeSettings.minimumOrderAmount,
            estimatedDeliveryMinutes: storeSettings.estimatedDeliveryMinutes,
            acceptingOrders: storeSettings.acceptingOrders,
            paymentProvider: storePaymentSettings.provider,
            paymentPixKey: storePaymentSettings.pixKey,
          })
          .from(stores)
          .innerJoin(tenants, eq(tenants.id, stores.tenantId))
          .innerJoin(storeSettings, and(eq(storeSettings.storeId, stores.id), eq(storeSettings.tenantId, stores.tenantId)))
          .leftJoin(storePaymentSettings, and(eq(storePaymentSettings.storeId, stores.id), eq(storePaymentSettings.tenantId, stores.tenantId)))
          .where(and(
            eq(tenants.slug, firstLine.tenantSlug),
            eq(stores.slug, firstLine.storeSlug),
            eq(stores.status, "approved"),
            eq(tenants.status, "active"),
          ))
          .limit(1);
        if (!store || `${store.tenantSlug}/${store.storeSlug}` !== storeKey) {
          throw new NotFoundError("Uma das lojas da sacola não está mais disponível.");
        }
        if (!store.acceptingOrders) throw new ConflictError(`${store.name} está com os pedidos pausados.`);
        if (input.paymentMethod !== "pix_direct" || store.paymentProvider !== "pix_direct" || !store.paymentPixKey) {
          throw new ConflictError(`${store.name} ainda não tem um meio de pagamento PIX disponível.`);
        }

        const quantityByProduct = new Map<string, number>();
        const noteByProduct = new Map<string, string>();
        const expectedPriceByProduct = new Map<string, number>();
        const expectedFees = new Set<number>();
        for (const line of lines) {
          const quantity = (quantityByProduct.get(line.productId) ?? 0) + line.quantity;
          if (quantity > 50) throw new ConflictError("A quantidade máxima por produto é 50 unidades.");
          quantityByProduct.set(line.productId, quantity);
          const expectedPrice = toCents(line.expectedUnitPrice);
          const previousPrice = expectedPriceByProduct.get(line.productId);
          if (previousPrice !== undefined && previousPrice !== expectedPrice) {
            throw new ConflictError("O preço de um produto mudou. Revise a sacola e tente novamente.");
          }
          expectedPriceByProduct.set(line.productId, expectedPrice);
          expectedFees.add(toCents(line.expectedDeliveryFee));
          if (line.note) noteByProduct.set(line.productId, line.note);
        }
        if (expectedFees.size !== 1 || !expectedFees.has(toCents(store.deliveryFee))) {
          throw new ConflictError(`A taxa de entrega de ${store.name} mudou. Revise a sacola e tente novamente.`);
        }
        const productIds = [...quantityByProduct.keys()];
        const storeProducts = await tx
          .select({
            id: products.id,
            name: products.name,
            price: products.price,
            preparationTimeMinutes: products.preparationTimeMinutes,
          })
          .from(products)
          .where(and(
            eq(products.tenantId, store.tenantId),
            eq(products.storeId, store.id),
            eq(products.isAvailable, true),
            inArray(products.id, productIds),
          ));
        if (storeProducts.length !== productIds.length) {
          throw new ConflictError("Um ou mais produtos não estão mais disponíveis nesta loja.");
        }

        const pricedLines = storeProducts.map((product) => {
          const quantity = quantityByProduct.get(product.id)!;
          const unitPriceCents = toCents(product.price);
          if (unitPriceCents !== expectedPriceByProduct.get(product.id)) {
            throw new ConflictError(`O preço de ${product.name} mudou. Revise a sacola e tente novamente.`);
          }
          return {
            productId: product.id,
            productName: product.name,
            quantity,
            unitPriceCents,
            lineTotalCents: unitPriceCents * quantity,
            note: noteByProduct.get(product.id) || null,
          };
        });
        const subtotalCents = pricedLines.reduce((sum, line) => sum + line.lineTotalCents, 0);
        const deliveryFeeCents = toCents(store.deliveryFee);
        const minimumCents = toCents(store.minimumOrderAmount);
        if (subtotalCents < minimumCents) {
          throw new ConflictError(`${store.name}: o pedido mínimo é R$ ${fromCents(minimumCents).replace(".", ",")}.`);
        }
        const totalCents = subtotalCents + deliveryFeeCents;
        if (!Number.isSafeInteger(totalCents) || totalCents > 999_999_999_999) {
          throw new ConflictError(`${store.name}: o total do pedido excede o limite permitido.`);
        }

        const publicNumber = newPublicNumber();
        const [order] = await tx
          .insert(orders)
          .values({
            tenantId: store.tenantId,
            storeId: store.id,
            storeName: store.name,
            customerId: customer.id,
            customerUserId: customer.userId,
            checkoutKey: input.checkoutKey,
            publicNumber,
            customerName: customer.name,
            customerPhone: customer.phone,
            deliveryAddress: address,
            customerNote: input.customerNote || null,
            subtotal: fromCents(subtotalCents),
            deliveryFee: fromCents(deliveryFeeCents),
            total: fromCents(totalCents),
            estimatedDeliveryMinutes: Math.min(
              999,
              Number(store.estimatedDeliveryMinutes) + Math.max(...storeProducts.map((product) => product.preparationTimeMinutes)),
            ),
            paymentStatus: "pending",
          })
          .returning({ id: orders.id });
        if (!order) throw new Error("O banco não retornou o pedido criado.");
        await tx.execute(sql`select
          set_config('app.scope', 'tenant', true),
          set_config('app.tenant_id', ${store.tenantId}, true),
          set_config('app.user_id', ${customer.userId}, true)`);
        await tx.insert(paymentTransactions).values({
          tenantId: store.tenantId,
          storeId: store.id,
          orderId: order.id,
          provider: "pix_direct",
          status: "pending",
          amount: fromCents(totalCents),
          externalReference: `PAY-${randomBytes(8).toString("hex").toUpperCase()}`,
          metadata: { source: "marketplace_checkout" },
        });

        await tx.insert(orderItems).values(pricedLines.map((line) => ({
          orderId: order.id,
          tenantId: store.tenantId,
          storeId: store.id,
          productId: line.productId,
          productName: line.productName,
          unitPrice: fromCents(line.unitPriceCents),
          quantity: line.quantity,
          lineTotal: fromCents(line.lineTotalCents),
          note: line.note,
        })));
        await tx.insert(orderStatusHistory).values({
          orderId: order.id,
          tenantId: store.tenantId,
          storeId: store.id,
          fromStatus: null,
          toStatus: "received",
          changedByUserId: customer.userId,
        });
        await tx.insert(notifications).values({
          tenantId: store.tenantId,
          storeId: store.id,
          orderId: order.id,
          recipientUserId: customer.userId,
          title: "Aguardando pagamento",
          body: `O pedido ${publicNumber} será enviado à loja assim que o PIX for confirmado.`,
        });

        await tx.execute(sql`select
          set_config('app.scope', 'tenant', true),
          set_config('app.tenant_id', ${store.tenantId}, true),
          set_config('app.user_id', ${customer.userId}, true)`);
        await recordAudit(tx, {
          action: "order.created",
          entityType: "order",
          entityId: order.id,
          tenantId: store.tenantId,
          storeId: store.id,
          actorUserId: customer.userId,
          metadata: { publicNumber, status: "received", paymentStatus: "pending" },
          meta,
        });
        await tx.execute(sql`select
          set_config('app.scope', 'anonymous', true),
          set_config('app.tenant_id', '', true),
          set_config('app.user_id', ${customer.userId}, true)`);
        created.push({ id: order.id, publicNumber, storeId: store.id });
      }
      return created.sort((a, b) => a.storeId.localeCompare(b.storeId));
    });
  } catch (error) {
    if (pgErrorCode(error) === "23505") {
      const duplicate = await findExistingCheckout(customer, input.checkoutKey);
      if (duplicate.length) return duplicate;
      throw new ConflictError("Não foi possível gerar um número único para o pedido. Tente novamente.");
    }
    throw error;
  }
}

export async function listCustomerOrders(customer: CustomerContext) {
  return withRls({ scope: "anonymous", userId: customer.userId }, async (tx) => {
    const customerOrders = await tx
      .select()
      .from(orders)
      .where(eq(orders.customerUserId, customer.userId))
      .orderBy(desc(orders.createdAt), asc(orders.storeId))
      .limit(100);
    if (!customerOrders.length) return [];
    const ids = customerOrders.map((order) => order.id);
    const items = await tx.select().from(orderItems).where(inArray(orderItems.orderId, ids)).orderBy(asc(orderItems.createdAt), asc(orderItems.id));
    const history = await tx.select().from(orderStatusHistory).where(inArray(orderStatusHistory.orderId, ids)).orderBy(asc(orderStatusHistory.createdAt));
    const customerNotifications = await tx
      .select()
      .from(notifications)
      .where(and(inArray(notifications.orderId, ids), eq(notifications.recipientUserId, customer.userId)))
      .orderBy(desc(notifications.createdAt));
    return customerOrders.map((order) => ({
      ...order,
      items: items.filter((item) => item.orderId === order.id),
      history: history.filter((entry) => entry.orderId === order.id),
      notifications: customerNotifications.filter((notification) => notification.orderId === order.id),
    }));
  });
}

export async function listKdsOrders(ctx: AuthContext) {
  requirePermission(ctx, "orders:read");
  const tenantId = requireTenantId(ctx);
  const rows = await withRls({ scope: "tenant", tenantId, userId: ctx.userId }, async (tx) => {
    const filters = [
      eq(orders.tenantId, tenantId),
      inArray(orders.status, ["received", "confirmed", "preparing", "ready", "awaiting_courier"]),
      eq(orders.paymentStatus, "paid"),
    ];
    if (ctx.storeId) filters.push(eq(orders.storeId, ctx.storeId));
    const activeOrders = await tx
      .select()
      .from(orders)
      .where(and(...filters))
      .orderBy(asc(orders.createdAt), asc(orders.id))
      .limit(200);
    if (!activeOrders.length) return [];
    const ids = activeOrders.map((order) => order.id);
    const items = await tx.select().from(orderItems).where(inArray(orderItems.orderId, ids)).orderBy(asc(orderItems.createdAt), asc(orderItems.id));
    const history = await tx.select().from(orderStatusHistory).where(inArray(orderStatusHistory.orderId, ids)).orderBy(asc(orderStatusHistory.createdAt));
    return activeOrders.map((order) => ({
      ...order,
      items: items.filter((item) => item.orderId === order.id),
      history: history.filter((entry) => entry.orderId === order.id),
    }));
  });
  return rows;
}

export async function transitionOrder(
  ctx: AuthContext,
  orderId: string,
  nextStatus: "confirmed" | "preparing" | "ready" | "awaiting_courier" | "cancelled",
  reason: string | null,
  meta: RequestMeta,
) {
  requirePermission(ctx, "orders:update");
  const tenantId = requireTenantId(ctx);
  const allowed: Record<string, readonly string[]> = {
    received: ["confirmed", "cancelled"],
    confirmed: ["preparing", "cancelled"],
    preparing: ["ready", "cancelled"],
    ready: ["awaiting_courier", "cancelled"],
  };
  await withRls({ scope: "tenant", tenantId, userId: ctx.userId }, async (tx) => {
    const orderFilters = [eq(orders.id, orderId), eq(orders.tenantId, tenantId)];
    if (ctx.storeId) orderFilters.push(eq(orders.storeId, ctx.storeId));
    const [order] = await tx
      .select({ id: orders.id, storeId: orders.storeId, customerUserId: orders.customerUserId, publicNumber: orders.publicNumber, status: orders.status, paymentStatus: orders.paymentStatus })
      .from(orders)
      .where(and(...orderFilters))
      .limit(1);
    if (!order) throw new NotFoundError("Pedido não encontrado.");
    if (!allowed[order.status]?.includes(nextStatus)) {
      throw new ConflictError(`Transição inválida: ${order.status} para ${nextStatus}.`);
    }
    if (order.paymentStatus !== "paid" && nextStatus !== "cancelled") {
      throw new ConflictError("O pedido só pode ser preparado depois da confirmação do pagamento.");
    }
    const cancellationReason = nextStatus === "cancelled" ? reason?.trim() ?? "" : null;
    if (nextStatus === "cancelled" && (!cancellationReason || cancellationReason.length < 5 || cancellationReason.length > 500)) {
      throw new ConflictError("Informe um motivo de cancelamento entre 5 e 500 caracteres.");
    }
    const now = new Date();
    const [updated] = await tx
      .update(orders)
      .set({
        status: nextStatus,
        cancellationReason,
        statusUpdatedAt: now,
        updatedAt: now,
      })
      .where(and(
        eq(orders.id, order.id),
        eq(orders.tenantId, tenantId),
        eq(orders.status, order.status),
        ...(ctx.storeId ? [eq(orders.storeId, ctx.storeId)] : []),
      ))
      .returning({ id: orders.id });
    if (!updated) throw new ConflictError("O pedido foi atualizado por outra pessoa. Atualize a tela e tente novamente.");

    await tx.insert(orderStatusHistory).values({
      orderId: order.id,
      tenantId,
      storeId: order.storeId,
      fromStatus: order.status,
      toStatus: nextStatus,
      changedByUserId: ctx.userId,
      reason: cancellationReason,
    });
    const labels = {
      confirmed: "confirmado",
      preparing: "em preparação",
      ready: "pronto",
      awaiting_courier: "aguardando motoboy",
      cancelled: "cancelado",
    } as const;
    const body = nextStatus === "cancelled"
      ? `O pedido ${order.publicNumber} foi cancelado. Motivo: ${cancellationReason}`
      : `O pedido ${order.publicNumber} está ${labels[nextStatus]}.`;
    await tx.insert(notifications).values([
      {
        tenantId,
        storeId: order.storeId,
        orderId: order.id,
        recipientUserId: order.customerUserId,
        title: "Atualização do pedido",
        body,
      },
      {
        tenantId,
        storeId: order.storeId,
        orderId: order.id,
        title: `Pedido ${order.publicNumber} atualizado`,
        body: `Status alterado para ${labels[nextStatus]}.`,
      },
    ]);
    await recordAudit(tx, {
      action: `order.status.${nextStatus}`,
      entityType: "order",
      entityId: order.id,
      tenantId,
      storeId: order.storeId,
      actorUserId: ctx.userId,
      metadata: { from: order.status, to: nextStatus, reason: cancellationReason ?? undefined },
      meta,
    });
  });
  if (nextStatus === "preparing" || nextStatus === "awaiting_courier") {
    try {
      await autoDispatchPreparingOrders(ctx, meta);
    } catch (error) {
      console.error("Automatic courier dispatch failed after order status update.", error);
    }
  }
}

export async function listStoreNotifications(ctx: AuthContext) {
  requirePermission(ctx, "notifications:read");
  const tenantId = requireTenantId(ctx);
  const filters = [eq(notifications.tenantId, tenantId), isNull(notifications.recipientUserId)];
  if (ctx.storeId) filters.push(eq(notifications.storeId, ctx.storeId));
  return withRls({ scope: "tenant", tenantId, userId: ctx.userId }, (tx) =>
    tx
      .select({
        id: notifications.id,
        title: notifications.title,
        body: notifications.body,
        readAt: notifications.readAt,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(and(...filters))
      .orderBy(desc(notifications.createdAt))
      .limit(100),
  );
}

export async function markStoreNotificationRead(ctx: AuthContext, notificationId: string) {
  requirePermission(ctx, "notifications:read");
  const tenantId = requireTenantId(ctx);
  const filters = [
    eq(notifications.id, notificationId),
    eq(notifications.tenantId, tenantId),
    isNull(notifications.recipientUserId),
    isNull(notifications.readAt),
  ];
  if (ctx.storeId) filters.push(eq(notifications.storeId, ctx.storeId));
  const [updated] = await withRls({ scope: "tenant", tenantId, userId: ctx.userId }, (tx) =>
    tx
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(...filters))
      .returning({ id: notifications.id }),
  );
  if (!updated) throw new NotFoundError("Notificação não encontrada ou já lida.");
}

export async function markCustomerNotificationRead(customer: CustomerContext, notificationId: string) {
  const [updated] = await withRls({ scope: "anonymous", userId: customer.userId }, (tx) =>
    tx
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(
        eq(notifications.id, notificationId),
        eq(notifications.recipientUserId, customer.userId),
        isNull(notifications.readAt),
      ))
      .returning({ id: notifications.id }),
  );
  if (!updated) throw new NotFoundError("Notificação não encontrada ou já lida.");
}
