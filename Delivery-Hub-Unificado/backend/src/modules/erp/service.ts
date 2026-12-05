import "server-only";
import { randomBytes } from "node:crypto";
import { and, asc, count, desc, eq, gte, inArray, isNull, notInArray, or, sql } from "drizzle-orm";
import { withRls, type Tx } from "@/db";
import {
  cashMovements,
  cashRegisters,
  financialEntries,
  inventory,
  inventoryMovements,
  posSaleItems,
  posSaleStatusHistory,
  posSales,
  paymentTransactions,
  products,
  roles,
  storeSettings,
  stores,
  userRoles,
  users,
} from "@/db/schema";
import { hashPassword } from "@/lib/security/password";
import { ConflictError, NotFoundError, pgErrorCode } from "@/lib/errors";
import { requirePermission, requireTenantId, type AuthContext } from "@/lib/permissions";
import { rlsFromContext } from "@/modules/auth/context";
import { recordAudit, type RequestMeta } from "@/modules/audit/service";
import type {
  cashMovementSchema,
  closeRegisterSchema,
  employeeSchema,
  employeeStatusSchema,
  financialEntrySchema,
  inventoryMovementSchema,
  openRegisterSchema,
  posSaleSchema,
  settleEntrySchema,
} from "./schemas";
import type { z } from "zod";

type StoreScope = { tenantId: string; storeId: string; storeName: string };
type MoneyInput = string;
type PosInput = z.infer<typeof posSaleSchema>;
type InventoryInput = z.infer<typeof inventoryMovementSchema>;
type FinancialInput = z.infer<typeof financialEntrySchema>;
type EmployeeInput = z.infer<typeof employeeSchema>;
type EmployeeStatusInput = z.infer<typeof employeeStatusSchema>;
type CashInput = z.infer<typeof cashMovementSchema>;
type OpenInput = z.infer<typeof openRegisterSchema>;
type CloseInput = z.infer<typeof closeRegisterSchema>;
type SettleInput = z.infer<typeof settleEntrySchema>;

function toCents(value: MoneyInput) {
  const match = /^(-?)(\d{1,10})(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) throw new ConflictError("Informe um valor monetário válido.");
  const absolute = Number(match[2]) * 100 + Number((match[3] ?? "").padEnd(2, "0"));
  const cents = match[1] === "-" ? -absolute : absolute;
  if (!Number.isSafeInteger(cents)) throw new ConflictError("O valor informado excede o limite permitido.");
  return cents;
}

function fromCents(cents: number) {
  const sign = cents < 0 ? "-" : "";
  const absolute = Math.abs(cents);
  return `${sign}${Math.floor(absolute / 100)}.${String(absolute % 100).padStart(2, "0")}`;
}

function quantityToMilli(value: string) {
  const match = /^(\d{1,9})(?:\.(\d{1,3}))?$/.exec(value);
  if (!match) throw new ConflictError("Informe uma quantidade válida.");
  const milli = Number(match[1]) * 1000 + Number((match[2] ?? "").padEnd(3, "0"));
  if (!Number.isSafeInteger(milli)) throw new ConflictError("A quantidade excede o limite permitido.");
  return milli;
}

function fromMilli(milli: number) {
  const sign = milli < 0 ? "-" : "";
  const absolute = Math.abs(milli);
  return `${sign}${Math.floor(absolute / 1000)}.${String(absolute % 1000).padStart(3, "0")}`;
}

function publicSaleNumber() {
  return `PDV-${randomBytes(4).toString("hex").toUpperCase()}`;
}

async function getStoreScope(ctx: AuthContext): Promise<StoreScope> {
  const tenantId = requireTenantId(ctx);
  const [store] = await withRls(rlsFromContext(ctx), (tx) =>
    tx
      .select({ id: stores.id, name: stores.name })
      .from(stores)
      .where(ctx.storeId
        ? and(eq(stores.id, ctx.storeId), eq(stores.tenantId, tenantId))
        : eq(stores.tenantId, tenantId))
      .orderBy(asc(stores.createdAt))
      .limit(1),
  );
  if (!store) throw new NotFoundError("Loja não encontrada.");
  return { tenantId, storeId: store.id, storeName: store.name };
}

async function openRegisterFor(tx: Tx, scope: StoreScope, lock = false) {
  const query = tx
    .select()
    .from(cashRegisters)
    .where(and(
      eq(cashRegisters.storeId, scope.storeId),
      eq(cashRegisters.tenantId, scope.tenantId),
      eq(cashRegisters.status, "open"),
    ))
    .limit(1);
  const [register] = lock ? await query.for("update") : await query;
  return register;
}

async function expectedCashCents(tx: Tx, register: typeof cashRegisters.$inferSelect) {
  const [totals] = await tx.select({
    net: sql<string>`coalesce(sum(case
      when ${cashMovements.kind} in ('sale', 'supply', 'financial_income') then ${cashMovements.amount}
      else -${cashMovements.amount} end), 0)::text`,
  }).from(cashMovements).where(eq(cashMovements.registerId, register.id));
  return toCents(register.openingCash) + toCents(totals?.net ?? "0");
}

export async function getPosPageData(ctx: AuthContext) {
  requirePermission(ctx, "pos:read");
  const scope = await getStoreScope(ctx);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [register] = await tx.select().from(cashRegisters).where(and(
      eq(cashRegisters.storeId, scope.storeId),
      eq(cashRegisters.tenantId, scope.tenantId),
      eq(cashRegisters.status, "open"),
    )).limit(1);
    const [settings] = await tx.select({ deliveryFee: storeSettings.deliveryFee }).from(storeSettings).where(and(
      eq(storeSettings.storeId, scope.storeId),
      eq(storeSettings.tenantId, scope.tenantId),
    )).limit(1);
    const availableProducts = await tx
      .select({
        id: products.id,
        name: products.name,
        price: products.price,
        quantity: inventory.quantity,
      })
      .from(products)
      .leftJoin(inventory, and(
        eq(inventory.productId, products.id),
        eq(inventory.tenantId, products.tenantId),
        eq(inventory.storeId, products.storeId),
      ))
      .where(and(
        eq(products.storeId, scope.storeId),
        eq(products.tenantId, scope.tenantId),
        eq(products.isAvailable, true),
      ))
      .orderBy(asc(products.name));
    const recentSales = await tx
      .select({
        id: posSales.id,
        publicNumber: posSales.publicNumber,
        total: posSales.total,
        saleType: posSales.saleType,
        status: posSales.status,
        createdAt: posSales.createdAt,
      })
      .from(posSales)
      .where(and(eq(posSales.storeId, scope.storeId), eq(posSales.tenantId, scope.tenantId)))
      .orderBy(desc(posSales.createdAt))
      .limit(10);
    return { ...scope, deliveryFee: settings?.deliveryFee ?? "0.00", register: register ?? null, products: availableProducts, recentSales };
  });
}

export async function createPosSale(ctx: AuthContext, input: PosInput, meta: RequestMeta) {
  requirePermission(ctx, "pos:operate");
  const scope = await getStoreScope(ctx);
  if (input.saleType === "delivery" && (!input.customerName.trim() || !input.deliveryAddress.trim())) {
    throw new ConflictError("Informe o nome do cliente e o endereço para pedidos de delivery.");
  }
  const quantityByProduct = new Map<string, number>();
  const noteByProduct = new Map<string, string>();
  for (const line of input.items) {
    const total = (quantityByProduct.get(line.productId) ?? 0) + line.quantity;
    if (total > 50) throw new ConflictError("A quantidade máxima por produto é 50 unidades.");
    quantityByProduct.set(line.productId, total);
    if (line.note) noteByProduct.set(line.productId, line.note);
  }
  try {
    return await withRls(rlsFromContext(ctx), async (tx) => {
      const register = await openRegisterFor(tx, scope, true);
      if (!register) throw new ConflictError("Abra o caixa antes de registrar vendas.");
      const [previous] = await tx.select({
        publicNumber: posSales.publicNumber,
        changeGiven: posSales.changeGiven,
      }).from(posSales).where(and(
        eq(posSales.registerId, register.id),
        eq(posSales.checkoutKey, input.saleKey),
        eq(posSales.operatorUserId, ctx.userId),
      )).limit(1);
      if (previous) return { publicNumber: previous.publicNumber, changeGiven: previous.changeGiven, replayed: true };

      const productIds = [...quantityByProduct.keys()];
      const [settings] = await tx.select({ deliveryFee: storeSettings.deliveryFee }).from(storeSettings).where(and(
        eq(storeSettings.storeId, scope.storeId),
        eq(storeSettings.tenantId, scope.tenantId),
      )).limit(1);
      if (!settings) throw new NotFoundError("Configurações da loja não encontradas.");
      const deliveryFeeCents = input.saleType === "delivery" ? toCents(settings.deliveryFee) : 0;
      const selectedProducts = await tx.select({
        id: products.id,
        name: products.name,
        price: products.price,
      }).from(products).where(and(
        eq(products.tenantId, scope.tenantId),
        eq(products.storeId, scope.storeId),
        eq(products.isAvailable, true),
        inArray(products.id, productIds),
      ));
      if (selectedProducts.length !== productIds.length) {
        throw new ConflictError("Um ou mais produtos não estão disponíveis nesta loja.");
      }
      const stocks = await tx.select().from(inventory).where(and(
        eq(inventory.tenantId, scope.tenantId),
        eq(inventory.storeId, scope.storeId),
        inArray(inventory.productId, productIds),
      )).for("update");
      if (stocks.length !== productIds.length) {
        throw new ConflictError("Há produtos sem saldo cadastrado no estoque. Atualize o estoque antes da venda.");
      }
      const stockByProduct = new Map(stocks.map((stock) => [stock.productId, stock]));
      const pricedLines = selectedProducts.map((product) => {
        const quantity = quantityByProduct.get(product.id)!;
        const stock = stockByProduct.get(product.id);
        const availableMilli = stock ? quantityToMilli(stock.quantity) : 0;
        if (availableMilli < quantity * 1000) throw new ConflictError(`Estoque insuficiente para ${product.name}.`);
        const unitPriceCents = toCents(product.price);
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
      const totalCents = subtotalCents + deliveryFeeCents;
      if (totalCents <= 0 || !Number.isSafeInteger(totalCents) || totalCents > 999_999_999_999) {
        throw new ConflictError("O total da venda deve ser maior que zero.");
      }
      if (await expectedCashCents(tx, register) + totalCents > 999_999_999_999) {
        throw new ConflictError("O saldo esperado do caixa excederia o limite permitido.");
      }
      const cashReceivedCents = toCents(input.cashReceived);
      if (cashReceivedCents < totalCents) throw new ConflictError("O dinheiro recebido não cobre o total da venda.");
      const changeCents = cashReceivedCents - totalCents;
      const publicNumber = publicSaleNumber();
      const [sale] = await tx.insert(posSales).values({
        tenantId: scope.tenantId,
        storeId: scope.storeId,
        registerId: register.id,
        operatorUserId: ctx.userId,
        checkoutKey: input.saleKey,
        publicNumber,
        saleType: input.saleType,
        customerName: input.customerName.trim() || null,
        customerPhone: input.customerPhone.trim() || null,
        deliveryAddress: input.saleType === "delivery" ? input.deliveryAddress.trim() : null,
        notes: input.notes.trim() || null,
        subtotal: fromCents(subtotalCents),
        deliveryFee: fromCents(deliveryFeeCents),
        total: fromCents(totalCents),
        cashReceived: fromCents(cashReceivedCents),
        changeGiven: fromCents(changeCents),
      }).returning({ id: posSales.id });
      if (!sale) throw new Error("O banco não retornou a venda criada.");
      await tx.insert(posSaleItems).values(pricedLines.map((line) => ({
        saleId: sale.id,
        tenantId: scope.tenantId,
        storeId: scope.storeId,
        productId: line.productId,
        productName: line.productName,
        unitPrice: fromCents(line.unitPriceCents),
        quantity: line.quantity,
        lineTotal: fromCents(line.lineTotalCents),
        note: line.note,
      })));
      for (const line of pricedLines) {
        const [updatedStock] = await tx.update(inventory).set({
          quantity: sql`${inventory.quantity} - ${line.quantity}`,
          updatedAt: new Date(),
        }).where(and(
          eq(inventory.productId, line.productId),
          eq(inventory.tenantId, scope.tenantId),
          eq(inventory.storeId, scope.storeId),
          sql`${inventory.quantity} >= ${line.quantity}`,
        )).returning({ quantity: inventory.quantity });
        if (!updatedStock) throw new ConflictError(`Estoque insuficiente para ${line.productName}.`);
        await tx.insert(inventoryMovements).values({
          tenantId: scope.tenantId,
          storeId: scope.storeId,
          productId: line.productId,
          saleId: sale.id,
          actorUserId: ctx.userId,
          kind: "sale",
          quantityDelta: fromMilli(-line.quantity * 1000),
          quantityAfter: updatedStock.quantity,
          reason: `Venda ${publicNumber}`,
        });
      }
      await tx.insert(cashMovements).values({
        tenantId: scope.tenantId,
        storeId: scope.storeId,
        registerId: register.id,
        saleId: sale.id,
        actorUserId: ctx.userId,
        kind: "sale",
        amount: fromCents(totalCents),
        description: `Venda ${publicNumber}`,
      });
      await tx.insert(paymentTransactions).values({
        tenantId: scope.tenantId,
        storeId: scope.storeId,
        posSaleId: sale.id,
        provider: "manual",
        status: "paid",
        amount: fromCents(totalCents),
        externalReference: publicNumber,
        reconciledAt: new Date(),
        reconciledByUserId: ctx.userId,
        metadata: { source: "pdv", method: "cash" },
      });
      await tx.insert(posSaleStatusHistory).values({
        saleId: sale.id,
        tenantId: scope.tenantId,
        storeId: scope.storeId,
        fromStatus: null,
        toStatus: "received",
        changedByUserId: ctx.userId,
      });
      await recordAudit(tx, {
        action: "pos.sale.created",
        entityType: "pos_sale",
        entityId: sale.id,
        tenantId: scope.tenantId,
        storeId: scope.storeId,
        actorUserId: ctx.userId,
        metadata: { publicNumber, saleType: input.saleType, total: fromCents(totalCents), itemCount: pricedLines.length },
        meta,
      });
      return { publicNumber, changeGiven: fromCents(changeCents), replayed: false };
    });
  } catch (error) {
    if (pgErrorCode(error) === "23505") {
      const previous = await withRls(rlsFromContext(ctx), async (tx) => {
        const [row] = await tx.select({
          publicNumber: posSales.publicNumber,
          changeGiven: posSales.changeGiven,
        }).from(posSales).where(and(
          eq(posSales.storeId, scope.storeId),
          eq(posSales.checkoutKey, input.saleKey),
          eq(posSales.operatorUserId, ctx.userId),
        )).limit(1);
        return row;
      });
      if (previous) return { ...previous, replayed: true };
    }
    throw error;
  }
}

export async function getCashPageData(ctx: AuthContext) {
  requirePermission(ctx, "cash:manage");
  const scope = await getStoreScope(ctx);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [register] = await tx.select().from(cashRegisters).where(and(
      eq(cashRegisters.storeId, scope.storeId),
      eq(cashRegisters.tenantId, scope.tenantId),
      eq(cashRegisters.status, "open"),
    )).limit(1);
    const history = await tx.select().from(cashRegisters).where(and(
      eq(cashRegisters.storeId, scope.storeId),
      eq(cashRegisters.tenantId, scope.tenantId),
    )).orderBy(desc(cashRegisters.openedAt)).limit(10);
    const movements = register ? await tx.select().from(cashMovements).where(eq(cashMovements.registerId, register.id))
      .orderBy(desc(cashMovements.createdAt)).limit(30) : [];
    let expectedCash = "0.00";
    if (register) {
      expectedCash = fromCents(await expectedCashCents(tx, register));
    }
    return { ...scope, register: register ?? null, history, movements, expectedCash };
  });
}

export async function openCashRegister(ctx: AuthContext, input: OpenInput, meta: RequestMeta) {
  requirePermission(ctx, "cash:manage");
  const scope = await getStoreScope(ctx);
  const openingCents = toCents(input.openingCash);
  try {
    await withRls(rlsFromContext(ctx), async (tx) => {
      const [existing] = await tx.select({ id: cashRegisters.id }).from(cashRegisters).where(and(
        eq(cashRegisters.storeId, scope.storeId),
        eq(cashRegisters.status, "open"),
      )).limit(1);
      if (existing) throw new ConflictError("Já existe um caixa aberto nesta loja.");
      const [register] = await tx.insert(cashRegisters).values({
        tenantId: scope.tenantId,
        storeId: scope.storeId,
        operatorUserId: ctx.userId,
        openingCash: fromCents(openingCents),
      }).returning({ id: cashRegisters.id });
      if (!register) throw new Error("O banco não retornou o caixa aberto.");
      await recordAudit(tx, {
        action: "cash.register.opened",
        entityType: "cash_register",
        entityId: register.id,
        tenantId: scope.tenantId,
        storeId: scope.storeId,
        actorUserId: ctx.userId,
        metadata: { openingCash: fromCents(openingCents) },
        meta,
      });
    });
  } catch (error) {
    if (pgErrorCode(error) === "23505") throw new ConflictError("Já existe um caixa aberto nesta loja.");
    throw error;
  }
}

export async function closeCashRegister(ctx: AuthContext, input: CloseInput, meta: RequestMeta) {
  requirePermission(ctx, "cash:manage");
  const scope = await getStoreScope(ctx);
  const countedCents = toCents(input.closingCounted);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const register = await openRegisterFor(tx, scope, true);
    if (!register) throw new NotFoundError("Não há caixa aberto para fechar.");
    const expectedCents = await expectedCashCents(tx, register);
    const now = new Date();
    const [closed] = await tx.update(cashRegisters).set({
      status: "closed",
      closingExpected: fromCents(expectedCents),
      closingCounted: fromCents(countedCents),
      closingDifference: fromCents(countedCents - expectedCents),
      closedAt: now,
      closedByUserId: ctx.userId,
    }).where(and(eq(cashRegisters.id, register.id), eq(cashRegisters.status, "open")))
      .returning({ id: cashRegisters.id });
    if (!closed) throw new ConflictError("O caixa foi fechado por outra pessoa. Atualize a tela.");
    await recordAudit(tx, {
      action: "cash.register.closed",
      entityType: "cash_register",
      entityId: register.id,
      tenantId: scope.tenantId,
      storeId: scope.storeId,
      actorUserId: ctx.userId,
      metadata: {
        expected: fromCents(expectedCents),
        counted: fromCents(countedCents),
        difference: fromCents(countedCents - expectedCents),
      },
      meta,
    });
    return { expected: fromCents(expectedCents), counted: fromCents(countedCents), difference: fromCents(countedCents - expectedCents) };
  });
}

export async function recordCashMovement(ctx: AuthContext, input: CashInput, meta: RequestMeta) {
  requirePermission(ctx, "cash:manage");
  const amountCents = toCents(input.amount);
  if (amountCents <= 0) throw new ConflictError("O valor da movimentação deve ser maior que zero.");
  const scope = await getStoreScope(ctx);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const register = await openRegisterFor(tx, scope, true);
    if (!register) throw new ConflictError("Abra o caixa antes de registrar uma movimentação.");
    const currentBalance = await expectedCashCents(tx, register);
    const nextBalance = currentBalance + (input.kind === "supply" ? amountCents : -amountCents);
    if (nextBalance < 0) throw new ConflictError("A retirada excede o dinheiro disponível no caixa.");
    if (nextBalance > 999_999_999_999) throw new ConflictError("O saldo esperado do caixa excederia o limite permitido.");
    await tx.insert(cashMovements).values({
      tenantId: scope.tenantId,
      storeId: scope.storeId,
      registerId: register.id,
      actorUserId: ctx.userId,
      kind: input.kind,
      amount: fromCents(amountCents),
      description: input.description.trim(),
    });
    await recordAudit(tx, {
      action: `cash.movement.${input.kind}`,
      entityType: "cash_register",
      entityId: register.id,
      tenantId: scope.tenantId,
      storeId: scope.storeId,
      actorUserId: ctx.userId,
      metadata: { amount: fromCents(amountCents), description: input.description.trim() },
      meta,
    });
  });
}

export async function getInventoryPageData(ctx: AuthContext) {
  requirePermission(ctx, "inventory:manage");
  const scope = await getStoreScope(ctx);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const stock = await tx.select({
      productId: products.id,
      productName: products.name,
      isAvailable: products.isAvailable,
      quantity: inventory.quantity,
      minimumQuantity: inventory.minimumQuantity,
    }).from(products).leftJoin(inventory, and(
      eq(inventory.productId, products.id),
      eq(inventory.tenantId, products.tenantId),
      eq(inventory.storeId, products.storeId),
    )).where(and(eq(products.storeId, scope.storeId), eq(products.tenantId, scope.tenantId)))
      .orderBy(asc(products.name));
    const movements = await tx.select({
      id: inventoryMovements.id,
      productName: products.name,
      kind: inventoryMovements.kind,
      quantityDelta: inventoryMovements.quantityDelta,
      quantityAfter: inventoryMovements.quantityAfter,
      reason: inventoryMovements.reason,
      createdAt: inventoryMovements.createdAt,
    }).from(inventoryMovements).innerJoin(products, and(
      eq(products.id, inventoryMovements.productId),
      eq(products.tenantId, inventoryMovements.tenantId),
      eq(products.storeId, inventoryMovements.storeId),
    )).where(and(eq(inventoryMovements.storeId, scope.storeId), eq(inventoryMovements.tenantId, scope.tenantId)))
      .orderBy(desc(inventoryMovements.createdAt)).limit(30);
    return { ...scope, stock, movements };
  });
}

export async function recordInventoryMovement(ctx: AuthContext, input: InventoryInput, meta: RequestMeta) {
  requirePermission(ctx, "inventory:manage");
  const scope = await getStoreScope(ctx);
  const enteredMilli = quantityToMilli(input.quantity);
  const minimumMilli = quantityToMilli(input.minimumQuantity);
  if (enteredMilli <= 0 && input.kind !== "adjustment") throw new ConflictError("A quantidade deve ser maior que zero.");
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [product] = await tx.select({ id: products.id }).from(products).where(and(
      eq(products.id, input.productId),
      eq(products.tenantId, scope.tenantId),
      eq(products.storeId, scope.storeId),
    )).for("update").limit(1);
    if (!product) throw new NotFoundError("Produto não encontrado.");
    const [current] = await tx.select().from(inventory).where(and(
      eq(inventory.productId, input.productId),
      eq(inventory.tenantId, scope.tenantId),
      eq(inventory.storeId, scope.storeId),
    )).for("update").limit(1);
    const currentMilli = current ? quantityToMilli(current.quantity) : 0;
    const nextMilli = input.kind === "adjustment"
      ? enteredMilli
      : input.kind === "entry"
        ? currentMilli + enteredMilli
        : currentMilli - enteredMilli;
    if (nextMilli < 0) throw new ConflictError("O estoque não pode ficar negativo.");
    const deltaMilli = nextMilli - currentMilli;
    if (nextMilli > 999_999_999_999) throw new ConflictError("O saldo excede o limite permitido.");
    if (current) {
      await tx.update(inventory).set({
        quantity: fromMilli(nextMilli),
        minimumQuantity: fromMilli(minimumMilli),
        updatedAt: new Date(),
      }).where(eq(inventory.id, current.id));
    } else {
      await tx.insert(inventory).values({
        tenantId: scope.tenantId,
        storeId: scope.storeId,
        productId: input.productId,
        quantity: fromMilli(nextMilli),
        minimumQuantity: fromMilli(minimumMilli),
      });
    }
    await tx.insert(inventoryMovements).values({
      tenantId: scope.tenantId,
      storeId: scope.storeId,
      productId: input.productId,
      actorUserId: ctx.userId,
      kind: input.kind,
      quantityDelta: fromMilli(deltaMilli),
      quantityAfter: fromMilli(nextMilli),
      reason: input.reason.trim(),
    });
    await recordAudit(tx, {
      action: `inventory.movement.${input.kind}`,
      entityType: "product",
      entityId: input.productId,
      tenantId: scope.tenantId,
      storeId: scope.storeId,
      actorUserId: ctx.userId,
      metadata: {
        quantityDelta: fromMilli(deltaMilli),
        quantityAfter: fromMilli(nextMilli),
        minimumQuantity: fromMilli(minimumMilli),
        reason: input.reason.trim(),
      },
      meta,
    });
  });
}

export async function getFinancePageData(ctx: AuthContext) {
  requirePermission(ctx, "finance:manage");
  const scope = await getStoreScope(ctx);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const entries = await tx.select().from(financialEntries).where(and(
      eq(financialEntries.storeId, scope.storeId),
      eq(financialEntries.tenantId, scope.tenantId),
    )).orderBy(desc(financialEntries.createdAt)).limit(100);
    const totals = await tx.select({
      entryType: financialEntries.entryType,
      status: financialEntries.status,
      total: sql<string>`coalesce(sum(${financialEntries.amount}), 0)::text`,
    }).from(financialEntries).where(and(
      eq(financialEntries.storeId, scope.storeId),
      eq(financialEntries.tenantId, scope.tenantId),
    )).groupBy(financialEntries.entryType, financialEntries.status);
    const [register] = await tx.select({ id: cashRegisters.id }).from(cashRegisters).where(and(
      eq(cashRegisters.storeId, scope.storeId),
      eq(cashRegisters.status, "open"),
    )).limit(1);
    return { ...scope, entries, totals, hasOpenRegister: Boolean(register) };
  });
}

export async function createFinancialEntry(ctx: AuthContext, input: FinancialInput, meta: RequestMeta) {
  requirePermission(ctx, "finance:manage");
  const amountCents = toCents(input.amount);
  if (amountCents <= 0) throw new ConflictError("O valor deve ser maior que zero.");
  const scope = await getStoreScope(ctx);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [entry] = await tx.insert(financialEntries).values({
      tenantId: scope.tenantId,
      storeId: scope.storeId,
      entryType: input.entryType,
      title: input.title.trim(),
      amount: fromCents(amountCents),
      dueDate: input.dueDate || null,
      notes: input.notes.trim() || null,
      createdByUserId: ctx.userId,
    }).returning({ id: financialEntries.id });
    if (!entry) throw new Error("O banco não retornou a conta criada.");
    await recordAudit(tx, {
      action: `finance.entry.${input.entryType}.created`,
      entityType: "financial_entry",
      entityId: entry.id,
      tenantId: scope.tenantId,
      storeId: scope.storeId,
      actorUserId: ctx.userId,
      metadata: { amount: fromCents(amountCents), title: input.title.trim(), dueDate: input.dueDate || null },
      meta,
    });
  });
}

export async function settleFinancialEntry(ctx: AuthContext, input: SettleInput, meta: RequestMeta) {
  requirePermission(ctx, "finance:manage");
  const scope = await getStoreScope(ctx);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [entry] = await tx.select().from(financialEntries).where(and(
      eq(financialEntries.id, input.entryId),
      eq(financialEntries.tenantId, scope.tenantId),
      eq(financialEntries.storeId, scope.storeId),
    )).for("update").limit(1);
    if (!entry) throw new NotFoundError("Conta não encontrada.");
    if (entry.status !== "pending") throw new ConflictError("Somente contas pendentes podem ser baixadas.");
    let registerId: string | null = null;
    if (input.method === "cash") {
      const register = await openRegisterFor(tx, scope, true);
      if (!register) throw new ConflictError("Abra o caixa antes de baixar uma conta em dinheiro.");
      const currentBalance = await expectedCashCents(tx, register);
      const nextBalance = currentBalance + (entry.entryType === "receivable" ? toCents(entry.amount) : -toCents(entry.amount));
      if (nextBalance < 0) throw new ConflictError("O pagamento excede o dinheiro disponível no caixa.");
      if (nextBalance > 999_999_999_999) throw new ConflictError("O saldo esperado do caixa excederia o limite permitido.");
      registerId = register.id;
    }
    const now = new Date();
    const [updated] = await tx.update(financialEntries).set({
      status: "settled",
      settledAt: now,
      settlementMethod: input.method,
      settledByUserId: ctx.userId,
      updatedAt: now,
    }).where(and(eq(financialEntries.id, entry.id), eq(financialEntries.status, "pending")))
      .returning({ id: financialEntries.id });
    if (!updated) throw new ConflictError("A conta foi baixada por outra pessoa. Atualize a tela.");
    if (registerId) {
      await tx.insert(cashMovements).values({
        tenantId: scope.tenantId,
        storeId: scope.storeId,
        registerId,
        financialEntryId: entry.id,
        actorUserId: ctx.userId,
        kind: entry.entryType === "receivable" ? "financial_income" : "financial_expense",
        amount: entry.amount,
        description: `Baixa em dinheiro: ${entry.title}`,
      });
    }
    await recordAudit(tx, {
      action: `finance.entry.${entry.entryType}.settled`,
      entityType: "financial_entry",
      entityId: entry.id,
      tenantId: scope.tenantId,
      storeId: scope.storeId,
      actorUserId: ctx.userId,
      metadata: { amount: entry.amount, method: input.method },
      meta,
    });
  });
}

export async function listPosKdsOrders(ctx: AuthContext) {
  requirePermission(ctx, "orders:read");
  const scope = await getStoreScope(ctx);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const active = await tx.select().from(posSales).where(and(
      eq(posSales.tenantId, scope.tenantId),
      eq(posSales.storeId, scope.storeId),
      eq(posSales.status, "completed"),
      inArray(posSales.kitchenStatus, ["received", "confirmed", "preparing", "ready", "awaiting_courier"]),
    )).orderBy(asc(posSales.createdAt), asc(posSales.id)).limit(200);
    if (!active.length) return [];
    const ids = active.map((sale) => sale.id);
    const [items, history] = await Promise.all([
      tx.select().from(posSaleItems).where(inArray(posSaleItems.saleId, ids)).orderBy(asc(posSaleItems.createdAt), asc(posSaleItems.id)),
      tx.select().from(posSaleStatusHistory).where(inArray(posSaleStatusHistory.saleId, ids)).orderBy(asc(posSaleStatusHistory.createdAt)),
    ]);
    return active.map((sale) => ({
      ...sale,
      items: items.filter((item) => item.saleId === sale.id),
      history: history.filter((entry) => entry.saleId === sale.id),
    }));
  });
}

export async function transitionPosKitchenStatus(
  ctx: AuthContext,
  saleId: string,
  nextStatus: "confirmed" | "preparing" | "ready" | "awaiting_courier" | "picked_up" | "delivered" | "cancelled",
  reason: string | null,
  meta: RequestMeta,
) {
  requirePermission(ctx, "orders:update");
  if (nextStatus === "cancelled") {
    requirePermission(ctx, "pos:cancel");
    requirePermission(ctx, "cash:manage");
  }
  const scope = await getStoreScope(ctx);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [sale] = await tx.select().from(posSales).where(and(
      eq(posSales.id, saleId),
      eq(posSales.tenantId, scope.tenantId),
      eq(posSales.storeId, scope.storeId),
    )).for("update").limit(1);
    if (!sale || sale.status !== "completed") throw new NotFoundError("Venda do PDV não encontrada ou já cancelada.");
    const allowed: Record<string, readonly string[]> = {
      received: ["confirmed", "cancelled"],
      confirmed: ["preparing", "cancelled"],
      preparing: ["ready", "cancelled"],
      ready: sale.saleType === "onsite"
        ? ["delivered", "cancelled"]
        : sale.saleType === "pickup"
          ? ["picked_up", "cancelled"]
          : ["awaiting_courier", "cancelled"],
      awaiting_courier: ["delivered", "cancelled"],
    };
    if (!allowed[sale.kitchenStatus]?.includes(nextStatus)) {
      throw new ConflictError(`Transição inválida: ${sale.kitchenStatus} para ${nextStatus}.`);
    }
    const cancellationReason = nextStatus === "cancelled" ? reason?.trim() ?? "" : null;
    if (nextStatus === "cancelled" && ((cancellationReason ?? "").length < 5 || (cancellationReason ?? "").length > 500)) {
      throw new ConflictError("Informe um motivo de cancelamento entre 5 e 500 caracteres.");
    }
    if (nextStatus === "cancelled") {
      const register = await openRegisterFor(tx, scope, true);
      if (!register) throw new ConflictError("Abra o caixa para devolver o valor da venda cancelada.");
      if (await expectedCashCents(tx, register) < toCents(sale.total)) {
        throw new ConflictError("O caixa não tem saldo suficiente para devolver o valor desta venda.");
      }
      const items = await tx.select().from(posSaleItems).where(eq(posSaleItems.saleId, sale.id));
      for (const item of items) {
        const [restored] = await tx.update(inventory).set({
          quantity: sql`${inventory.quantity} + ${item.quantity}`,
          updatedAt: new Date(),
        }).where(and(
          eq(inventory.productId, item.productId),
          eq(inventory.tenantId, scope.tenantId),
          eq(inventory.storeId, scope.storeId),
        )).returning({ quantity: inventory.quantity });
        if (!restored) throw new ConflictError(`Não foi possível restaurar o estoque de ${item.productName}.`);
        await tx.insert(inventoryMovements).values({
          tenantId: scope.tenantId,
          storeId: scope.storeId,
          productId: item.productId,
          saleId: sale.id,
          actorUserId: ctx.userId,
          kind: "sale_reversal",
          quantityDelta: fromMilli(item.quantity * 1000),
          quantityAfter: restored.quantity,
          reason: `Cancelamento ${sale.publicNumber}`,
        });
      }
      await tx.insert(cashMovements).values({
        tenantId: scope.tenantId,
        storeId: scope.storeId,
        registerId: register.id,
        saleId: sale.id,
        actorUserId: ctx.userId,
        kind: "sale_reversal",
        amount: sale.total,
        description: `Devolução da venda ${sale.publicNumber}: ${cancellationReason}`,
      });
      await tx.update(paymentTransactions).set({
        status: "refunded",
        reconciledAt: null,
        reconciledByUserId: null,
        updatedAt: new Date(),
      }).where(and(
        eq(paymentTransactions.posSaleId, sale.id),
        eq(paymentTransactions.tenantId, scope.tenantId),
        eq(paymentTransactions.storeId, scope.storeId),
      ));
    }
    const now = new Date();
    const [updated] = await tx.update(posSales).set({
      kitchenStatus: nextStatus,
      status: nextStatus === "cancelled" ? "cancelled" : "completed",
      cancellationReason,
      statusUpdatedAt: now,
      updatedAt: now,
      cancelledAt: nextStatus === "cancelled" ? now : null,
    }).where(and(
      eq(posSales.id, sale.id),
      eq(posSales.kitchenStatus, sale.kitchenStatus),
      eq(posSales.status, "completed"),
    )).returning({ id: posSales.id });
    if (!updated) throw new ConflictError("O pedido foi atualizado por outra pessoa. Atualize a tela.");
    await tx.insert(posSaleStatusHistory).values({
      saleId: sale.id,
      tenantId: scope.tenantId,
      storeId: scope.storeId,
      fromStatus: sale.kitchenStatus,
      toStatus: nextStatus,
      changedByUserId: ctx.userId,
      reason: cancellationReason,
    });
    await recordAudit(tx, {
      action: `pos.sale.kitchen.${nextStatus}`,
      entityType: "pos_sale",
      entityId: sale.id,
      tenantId: scope.tenantId,
      storeId: scope.storeId,
      actorUserId: ctx.userId,
      metadata: { publicNumber: sale.publicNumber, from: sale.kitchenStatus, to: nextStatus, reason: cancellationReason ?? undefined },
      meta,
    });
  });
}

export async function listEmployees(ctx: AuthContext) {
  requirePermission(ctx, "employees:manage");
  const scope = await getStoreScope(ctx);
  const employees = await withRls(rlsFromContext(ctx), (tx) => tx.select({
    userId: users.id,
    name: users.name,
    email: users.email,
    status: users.status,
    roleKey: roles.key,
    roleName: roles.name,
    createdAt: userRoles.createdAt,
  }).from(userRoles)
    .innerJoin(users, eq(users.id, userRoles.userId))
    .innerJoin(roles, eq(roles.id, userRoles.roleId))
    .where(and(
      eq(userRoles.tenantId, scope.tenantId),
      eq(userRoles.storeId, scope.storeId),
      eq(roles.scope, "store"),
      notInArray(roles.key, ["courier_own", "courier_third_party"]),
    ))
    .orderBy(asc(users.name)));
  return { ...scope, employees };
}

export async function createEmployee(ctx: AuthContext, input: EmployeeInput, meta: RequestMeta) {
  requirePermission(ctx, "employees:manage");
  if (input.roleKey === "store_manager" && !ctx.roles.includes("store_owner")) {
    throw new ConflictError("Somente o proprietário pode conceder o papel de gerente.");
  }
  const scope = await getStoreScope(ctx);
  const passwordHash = await hashPassword(input.password);
  try {
    return await withRls(rlsFromContext(ctx), async (tx) => {
      const [existing] = await tx.select({ id: users.id }).from(users)
        .where(sql`lower(${users.email}) = ${input.email.toLowerCase()}`).limit(1);
      if (existing) throw new ConflictError("Já existe um usuário com esse e-mail.");
      const [role] = await tx.select({ id: roles.id }).from(roles).where(and(
        eq(roles.key, input.roleKey),
        eq(roles.scope, "store"),
      )).limit(1);
      if (!role) throw new NotFoundError("Papel de funcionário não encontrado. Sincronize os papéis do sistema.");
      const [user] = await tx.insert(users).values({
        name: input.name.trim(),
        email: input.email.toLowerCase(),
        passwordHash,
      }).returning({ id: users.id });
      if (!user) throw new Error("O banco não retornou o funcionário criado.");
      await tx.insert(userRoles).values({
        userId: user.id,
        roleId: role.id,
        tenantId: scope.tenantId,
        storeId: scope.storeId,
      });
      await recordAudit(tx, {
        action: "employee.created",
        entityType: "user",
        entityId: user.id,
        tenantId: scope.tenantId,
        storeId: scope.storeId,
        actorUserId: ctx.userId,
        metadata: { roleKey: input.roleKey, email: input.email.toLowerCase() },
        meta,
      });
      return { id: user.id };
    });
  } catch (error) {
    if (pgErrorCode(error) === "23505") throw new ConflictError("Já existe um usuário com esse e-mail ou papel.");
    throw error;
  }
}

export async function setEmployeeStatus(ctx: AuthContext, input: EmployeeStatusInput, meta: RequestMeta) {
  requirePermission(ctx, "employees:manage");
  if (input.userId === ctx.userId && input.status === "disabled") {
    throw new ConflictError("Você não pode desativar o próprio acesso.");
  }
  const scope = await getStoreScope(ctx);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [membership] = await tx.select({ userId: userRoles.userId }).from(userRoles)
      .where(and(
        eq(userRoles.userId, input.userId),
        eq(userRoles.tenantId, scope.tenantId),
        eq(userRoles.storeId, scope.storeId),
      )).limit(1);
    if (!membership) throw new NotFoundError("Funcionário não encontrado nesta loja.");
    const [updated] = await tx.update(users).set({ status: input.status, updatedAt: new Date() })
      .where(eq(users.id, input.userId)).returning({ id: users.id });
    if (!updated) throw new NotFoundError("Funcionário não encontrado.");
    await recordAudit(tx, {
      action: `employee.${input.status}`,
      entityType: "user",
      entityId: input.userId,
      tenantId: scope.tenantId,
      storeId: scope.storeId,
      actorUserId: ctx.userId,
      metadata: { status: input.status },
      meta,
    });
  });
}

export async function getReports(ctx: AuthContext) {
  requirePermission(ctx, "reports:read");
  const scope = await getStoreScope(ctx);
  const since = new Date();
  since.setDate(1);
  since.setHours(0, 0, 0, 0);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [cash] = await tx.select({
      sales: sql<string>`coalesce(sum(case when ${cashMovements.kind} = 'sale' then ${cashMovements.amount} else 0 end), 0)::text`,
      refunds: sql<string>`coalesce(sum(case when ${cashMovements.kind} = 'sale_reversal' then ${cashMovements.amount} else 0 end), 0)::text`,
      saleCount: sql<number>`count(*) filter (where ${cashMovements.kind} = 'sale')::int`,
    }).from(cashMovements).where(and(
      eq(cashMovements.storeId, scope.storeId),
      eq(cashMovements.tenantId, scope.tenantId),
      gte(cashMovements.createdAt, since),
    ));
    const pending = await tx.select({
      entryType: financialEntries.entryType,
      total: sql<string>`coalesce(sum(${financialEntries.amount}), 0)::text`,
      count: count(),
    }).from(financialEntries).where(and(
      eq(financialEntries.storeId, scope.storeId),
      eq(financialEntries.tenantId, scope.tenantId),
      eq(financialEntries.status, "pending"),
    )).groupBy(financialEntries.entryType);
    const [lowStock] = await tx.select({ count: count() }).from(products).leftJoin(inventory, and(
      eq(inventory.productId, products.id),
      eq(inventory.tenantId, products.tenantId),
      eq(inventory.storeId, products.storeId),
    )).where(and(
      eq(products.storeId, scope.storeId),
      eq(products.tenantId, scope.tenantId),
      or(isNull(inventory.id), sql`${inventory.quantity} <= ${inventory.minimumQuantity}`),
    ));
    return { ...scope, month: since, cash: cash ?? { sales: "0", refunds: "0", saleCount: 0 }, pending, lowStockCount: lowStock?.count ?? 0 };
  });
}
