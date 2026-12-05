import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { withRls, type Tx } from "@/db";
import {
  orders,
  notifications,
  paymentTransactions,
  storePaymentSettings,
  stores,
} from "@/db/schema";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { requirePermission, requireTenantId, type AuthContext } from "@/lib/permissions";
import { rlsFromContext } from "@/modules/auth/context";
import { recordAudit, type RequestMeta } from "@/modules/audit/service";
import type { z } from "zod";
import type { paymentSettingsSchema, reconcilePaymentSchema } from "./schemas";

type PaymentSettingsInput = z.infer<typeof paymentSettingsSchema>;
type ReconcileInput = z.infer<typeof reconcilePaymentSchema>;

async function getStoreScope(ctx: AuthContext) {
  const tenantId = requireTenantId(ctx);
  const [store] = await withRls(rlsFromContext(ctx), (tx) =>
    tx.select({ id: stores.id, name: stores.name }).from(stores)
      .where(ctx.storeId ? and(eq(stores.id, ctx.storeId), eq(stores.tenantId, tenantId)) : eq(stores.tenantId, tenantId))
      .orderBy(asc(stores.createdAt))
      .limit(1),
  );
  if (!store) throw new NotFoundError("Loja não encontrada.");
  return { tenantId, storeId: store.id, storeName: store.name };
}

export async function getPaymentsPageData(ctx: AuthContext) {
  requirePermission(ctx, "finance:manage");
  const scope = await getStoreScope(ctx);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [settings] = await tx.select().from(storePaymentSettings).where(and(
      eq(storePaymentSettings.tenantId, scope.tenantId),
      eq(storePaymentSettings.storeId, scope.storeId),
    ));
    const transactions = await tx.select({
      id: paymentTransactions.id,
      orderId: paymentTransactions.orderId,
      posSaleId: paymentTransactions.posSaleId,
      provider: paymentTransactions.provider,
      status: paymentTransactions.status,
      amount: paymentTransactions.amount,
      externalReference: paymentTransactions.externalReference,
      reconciledAt: paymentTransactions.reconciledAt,
      createdAt: paymentTransactions.createdAt,
    }).from(paymentTransactions).where(and(
      eq(paymentTransactions.tenantId, scope.tenantId),
      eq(paymentTransactions.storeId, scope.storeId),
    )).orderBy(desc(paymentTransactions.createdAt)).limit(100);
    return { ...scope, settings: settings ?? null, transactions };
  });
}

export async function updatePaymentSettings(ctx: AuthContext, input: PaymentSettingsInput, meta: RequestMeta) {
  requirePermission(ctx, "finance:manage");
  const scope = await getStoreScope(ctx);
  const webhookSecret = input.provider === "pix_direct" ? randomBytes(32).toString("hex") : null;
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [settings] = await tx.insert(storePaymentSettings).values({
      tenantId: scope.tenantId,
      storeId: scope.storeId,
      provider: input.provider,
      pixKey: input.provider === "pix_direct" ? input.pixKey : null,
      pixKeyType: input.provider === "pix_direct" ? input.pixKeyType : null,
      externalAccountReference: input.externalAccountReference || null,
      webhookSecretHash: webhookSecret ? createHash("sha256").update(webhookSecret).digest("hex") : null,
    }).onConflictDoUpdate({
      target: storePaymentSettings.storeId,
      set: {
        provider: input.provider,
        pixKey: input.provider === "pix_direct" ? input.pixKey : null,
        pixKeyType: input.provider === "pix_direct" ? input.pixKeyType : null,
        externalAccountReference: input.externalAccountReference || null,
        webhookSecretHash: webhookSecret ? createHash("sha256").update(webhookSecret).digest("hex") : null,
        updatedAt: new Date(),
      },
    }).returning({ id: storePaymentSettings.id });
    if (!settings) throw new Error("Falha ao salvar as configurações de pagamento.");
    await recordAudit(tx, {
      action: "payment.settings.updated",
      entityType: "store_payment_settings",
      entityId: settings.id,
      tenantId: scope.tenantId,
      storeId: scope.storeId,
      actorUserId: ctx.userId,
      metadata: { provider: input.provider, pixKeyConfigured: input.provider === "pix_direct" },
      meta,
    });
    return { webhookSecret };
  });
}

async function reconcileTransaction(tx: Tx, ctx: AuthContext, scope: Awaited<ReturnType<typeof getStoreScope>>, input: ReconcileInput, meta: RequestMeta) {
  const [transaction] = await tx.select().from(paymentTransactions).where(and(
    eq(paymentTransactions.id, input.transactionId),
    eq(paymentTransactions.tenantId, scope.tenantId),
    eq(paymentTransactions.storeId, scope.storeId),
  )).for("update");
  if (!transaction) throw new NotFoundError("Transação não encontrada.");
  if (transaction.status === "paid" && input.status === "paid") return transaction;
  if (transaction.status === "refunded" || transaction.status === "cancelled") {
    throw new ConflictError("Uma transação concluída ou cancelada não pode ser alterada.");
  }
  const reconciledAt = input.status === "paid" ? new Date() : null;
  const [updated] = await tx.update(paymentTransactions).set({
    status: input.status,
    externalReference: input.externalReference || transaction.externalReference,
    reconciledAt,
    reconciledByUserId: reconciledAt ? ctx.userId : null,
    updatedAt: new Date(),
  }).where(eq(paymentTransactions.id, transaction.id)).returning();
  if (!updated) throw new Error("Falha ao atualizar a transação.");
  if (transaction.orderId) {
    const [order] = await tx.update(orders).set({
      paymentStatus: input.status === "paid"
        ? "paid"
        : input.status === "failed"
          ? "failed"
          : input.status === "refunded"
            ? "refunded"
            : "not_processed",
      updatedAt: new Date(),
    }).where(and(
      eq(orders.id, transaction.orderId),
      eq(orders.tenantId, scope.tenantId),
      eq(orders.storeId, scope.storeId),
    )).returning({ id: orders.id, publicNumber: orders.publicNumber });
    if (input.status === "paid" && transaction.status !== "paid" && order) {
      const [existingNotification] = await tx.select({ id: notifications.id }).from(notifications).where(and(
        eq(notifications.orderId, order.id),
        isNull(notifications.recipientUserId),
      )).limit(1);
      if (!existingNotification) {
        await tx.insert(notifications).values({
          tenantId: scope.tenantId,
          storeId: scope.storeId,
          orderId: order.id,
          title: `Novo pedido ${order.publicNumber}`,
          body: "Pagamento confirmado. O pedido está liberado para a cozinha.",
        });
      }
    }
  }
  await recordAudit(tx, {
    action: "payment.transaction.reconciled",
    entityType: "payment_transaction",
    entityId: transaction.id,
    tenantId: scope.tenantId,
    storeId: scope.storeId,
    actorUserId: ctx.userId,
    metadata: { status: input.status, externalReference: input.externalReference || null },
    meta,
  });
  return updated;
}

export async function reconcilePayment(ctx: AuthContext, input: ReconcileInput, meta: RequestMeta) {
  requirePermission(ctx, "finance:manage");
  const scope = await getStoreScope(ctx);
  return withRls(rlsFromContext(ctx), (tx) => reconcileTransaction(tx, ctx, scope, input, meta));
}
