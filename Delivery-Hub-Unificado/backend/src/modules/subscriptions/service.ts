import "server-only";

import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";
import { withRls } from "@/db";
import {
  paymentTransactions,
  orders,
  platformCharges,
  subscriptionPlans,
  tenantSubscriptions,
  tenants,
} from "@/db/schema";
import { ConflictError, NotFoundError, pgErrorCode } from "@/lib/errors";
import { requirePermission, requirePlatform, type AuthContext } from "@/lib/permissions";
import { rlsFromContext } from "@/modules/auth/context";
import { recordAudit, type RequestMeta } from "@/modules/audit/service";
import type { z } from "zod";
import type {
  assignSubscriptionSchema,
  createPlatformChargeSchema,
  createSubscriptionPlanSchema,
  settlePlatformChargeSchema,
} from "./schemas";

type PlanInput = z.infer<typeof createSubscriptionPlanSchema>;
type AssignInput = z.infer<typeof assignSubscriptionSchema>;
type ChargeInput = z.infer<typeof createPlatformChargeSchema>;
type SettleInput = z.infer<typeof settlePlatformChargeSchema>;

function toCents(value: string) {
  const match = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) throw new ConflictError("Informe um valor monetário válido.");
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) throw new ConflictError("O valor excede o limite permitido.");
  return cents;
}

function fromCents(cents: number) {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

export async function getSubscriptionsPageData(ctx: AuthContext) {
  requirePlatform(ctx);
  requirePermission(ctx, "subscriptions:manage");
  return withRls(rlsFromContext(ctx), async (tx) => {
    const plans = await tx.select().from(subscriptionPlans).orderBy(asc(subscriptionPlans.name));
    const subscriptions = await tx.select({
      subscription: tenantSubscriptions,
      tenant: tenants,
      plan: subscriptionPlans,
    }).from(tenantSubscriptions)
      .innerJoin(tenants, eq(tenants.id, tenantSubscriptions.tenantId))
      .innerJoin(subscriptionPlans, eq(subscriptionPlans.id, tenantSubscriptions.planId))
      .orderBy(asc(tenants.name));
    const charges = await tx.select({
      charge: platformCharges,
      tenantName: tenants.name,
    }).from(platformCharges)
      .innerJoin(tenants, eq(tenants.id, platformCharges.tenantId))
      .orderBy(desc(platformCharges.createdAt))
      .limit(200);
    const tenantRows = await tx.select({ id: tenants.id, name: tenants.name, status: tenants.status }).from(tenants).orderBy(asc(tenants.name));
    const pending = await tx.select({ count: sql<number>`count(*)::int`, total: sql<string>`coalesce(sum(amount),0)::text` })
      .from(platformCharges).where(eq(platformCharges.status, "pending"));
    const overdue = await tx.select({ count: sql<number>`count(*)::int`, total: sql<string>`coalesce(sum(amount),0)::text` })
      .from(platformCharges).where(eq(platformCharges.status, "overdue"));
    return {
      plans,
      subscriptions,
      charges,
      tenants: tenantRows,
      pending: pending[0] ?? { count: 0, total: "0" },
      overdue: overdue[0] ?? { count: 0, total: "0" },
    };
  });
}

export async function createSubscriptionPlan(ctx: AuthContext, input: PlanInput, meta: RequestMeta) {
  requirePlatform(ctx);
  requirePermission(ctx, "subscriptions:manage");
  const commission = Number(input.commissionPercent);
  const deliveryFeePercent = Number(input.deliveryFeePercent);
  if (!Number.isFinite(commission) || commission < 0 || commission > 100 || !Number.isFinite(deliveryFeePercent) || deliveryFeePercent < 0 || deliveryFeePercent > 100) {
    throw new ConflictError("A comissão deve estar entre 0% e 100%");
  }
  try {
    return await withRls(rlsFromContext(ctx), async (tx) => {
      const [plan] = await tx.insert(subscriptionPlans).values({
        name: input.name,
        slug: input.slug,
        description: input.description,
        monthlyFee: input.monthlyFee,
        commissionPercent: input.commissionPercent,
        deliveryFeePercent: input.deliveryFeePercent,
        usesPlatformCouriers: input.usesPlatformCouriers,
        trialDays: input.trialDays,
      }).returning({ id: subscriptionPlans.id });
      if (!plan) throw new Error("O plano não foi criado.");
      await recordAudit(tx, {
        action: "subscription.plan.created",
        entityType: "subscription_plan",
        entityId: plan.id,
        actorUserId: ctx.userId,
        metadata: { name: input.name, monthlyFee: input.monthlyFee, commissionPercent: input.commissionPercent },
        meta,
      });
      return plan;
    });
  } catch (error) {
    if (pgErrorCode(error) === "23505") throw new ConflictError("Já existe um plano com esse identificador.");
    throw error;
  }
}

export async function assignSubscription(ctx: AuthContext, input: AssignInput, meta: RequestMeta) {
  requirePlatform(ctx);
  requirePermission(ctx, "subscriptions:manage");
  const [tenant] = await withRls(rlsFromContext(ctx), (tx) =>
    tx.select({ id: tenants.id }).from(tenants).where(eq(tenants.id, input.tenantId)).limit(1),
  );
  if (!tenant) throw new NotFoundError("Conta não encontrada.");
  const [plan] = await withRls(rlsFromContext(ctx), (tx) =>
    tx.select().from(subscriptionPlans).where(and(eq(subscriptionPlans.id, input.planId), eq(subscriptionPlans.isActive, true))).limit(1),
  );
  if (!plan) throw new NotFoundError("Plano ativo não encontrado.");
  const now = new Date();
  const periodEnd = new Date(now);
  periodEnd.setUTCDate(periodEnd.getUTCDate() + input.periodDays);
  const trialEndsAt = plan.trialDays > 0 ? new Date(now.getTime() + plan.trialDays * 86_400_000) : null;
  try {
    return await withRls(rlsFromContext(ctx), async (tx) => {
      const [subscription] = await tx.insert(tenantSubscriptions).values({
        tenantId: input.tenantId,
        planId: input.planId,
        status: input.status,
        trialEndsAt,
        currentPeriodStart: now.toISOString().slice(0, 10),
        currentPeriodEnd: periodEnd.toISOString().slice(0, 10),
      }).onConflictDoUpdate({
        target: tenantSubscriptions.tenantId,
        set: {
          planId: input.planId,
          status: input.status,
          trialEndsAt,
          currentPeriodStart: now.toISOString().slice(0, 10),
          currentPeriodEnd: periodEnd.toISOString().slice(0, 10),
          cancelledAt: input.status === "cancelled" ? now : null,
          updatedAt: now,
        },
      }).returning({ id: tenantSubscriptions.id });
      if (!subscription) throw new Error("A assinatura não foi criada.");
      await recordAudit(tx, {
        action: "subscription.assigned",
        entityType: "tenant_subscription",
        entityId: subscription.id,
        tenantId: input.tenantId,
        actorUserId: ctx.userId,
        metadata: { planId: input.planId, status: input.status, periodDays: input.periodDays },
        meta,
      });
      return subscription;
    });
  } catch (error) {
    if (pgErrorCode(error) === "23505") throw new ConflictError("Não foi possível atualizar a assinatura.");
    throw error;
  }
}

export async function generateSubscriptionCharges(ctx: AuthContext, meta: RequestMeta) {
  requirePlatform(ctx);
  requirePermission(ctx, "subscriptions:manage");
  const now = new Date();
  const dueDate = now.toISOString().slice(0, 10);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const subscriptions = await tx.select({
      subscription: tenantSubscriptions,
      plan: subscriptionPlans,
      tenantName: tenants.name,
    }).from(tenantSubscriptions)
      .innerJoin(subscriptionPlans, eq(subscriptionPlans.id, tenantSubscriptions.planId))
      .innerJoin(tenants, eq(tenants.id, tenantSubscriptions.tenantId))
      .where(eq(tenantSubscriptions.status, "active"));
    let monthlyCreated = 0;
    let commissionCreated = 0;
    for (const row of subscriptions) {
      const monthlyCents = toCents(row.plan.monthlyFee);
      if (monthlyCents > 0) {
        const [existing] = await tx.select({ id: platformCharges.id }).from(platformCharges).where(and(
          eq(platformCharges.subscriptionId, row.subscription.id),
          eq(platformCharges.type, "monthly_fee"),
          eq(platformCharges.dueDate, dueDate),
        ));
        if (!existing) {
          await tx.insert(platformCharges).values({
            tenantId: row.subscription.tenantId,
            subscriptionId: row.subscription.id,
            type: "monthly_fee",
            amount: fromCents(monthlyCents),
            dueDate,
            description: `Mensalidade do plano ${row.plan.name}`,
          });
          monthlyCreated++;
        }
      }
      const commissionPercent = Number(row.plan.commissionPercent);
      const deliveryFeePercent = Number(row.plan.deliveryFeePercent);
      if (commissionPercent > 0 || deliveryFeePercent > 0) {
        const periodStart = new Date(row.subscription.currentPeriodStart);
        periodStart.setUTCHours(0, 0, 0, 0);
        const periodEnd = new Date(row.subscription.currentPeriodEnd);
        periodEnd.setUTCHours(23, 59, 59, 999);
        const [totals] = await tx.select({
          productGross: sql<string>`coalesce(sum(${orders.subtotal}),0)::text`,
          deliveryGross: sql<string>`coalesce(sum(${orders.deliveryFee}),0)::text`,
        }).from(paymentTransactions)
          .innerJoin(orders, eq(orders.id, paymentTransactions.orderId))
          .where(and(
          eq(paymentTransactions.tenantId, row.subscription.tenantId),
          eq(paymentTransactions.status, "paid"),
          gte(paymentTransactions.createdAt, periodStart),
          lte(paymentTransactions.createdAt, periodEnd),
        ));
        const productGrossCents = toCents(totals?.productGross ?? "0");
        const deliveryGrossCents = toCents(totals?.deliveryGross ?? "0");
        const grossCents = productGrossCents + deliveryGrossCents;
        if (grossCents > 0) {
          const commissionCents = Math.round(productGrossCents * commissionPercent / 100)
            + Math.round(deliveryGrossCents * deliveryFeePercent / 100);
          if (commissionCents > 0) {
            const [existing] = await tx.select({ id: platformCharges.id }).from(platformCharges).where(and(
              eq(platformCharges.subscriptionId, row.subscription.id),
              eq(platformCharges.type, "commission"),
              eq(platformCharges.dueDate, dueDate),
            ));
            if (!existing) {
              await tx.insert(platformCharges).values({
                tenantId: row.subscription.tenantId,
                subscriptionId: row.subscription.id,
                type: "commission",
                amount: fromCents(commissionCents),
                grossAmount: fromCents(grossCents),
                commissionPercentSnapshot: row.plan.commissionPercent,
                deliveryFeePercentSnapshot: row.plan.deliveryFeePercent,
                dueDate,
                description: `Comissão de ${commissionPercent}% sobre produtos e ${deliveryFeePercent}% sobre entregas`,
              });
              commissionCreated++;
            }
          }
        }
      }
    }
    await recordAudit(tx, {
      action: "subscription.charges.generated",
      entityType: "platform_charges",
      entityId: "00000000-0000-0000-0000-000000000000",
      actorUserId: ctx.userId,
      metadata: { monthlyCreated, commissionCreated },
      meta,
    });
    return { monthlyCreated, commissionCreated };
  });
}

export async function createPlatformCharge(ctx: AuthContext, input: ChargeInput, meta: RequestMeta) {
  requirePlatform(ctx);
  requirePermission(ctx, "subscriptions:manage");
  const amountCents = toCents(input.amount);
  if (amountCents < 0) throw new ConflictError("O valor da cobrança não pode ser negativo.");
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [subscription] = await tx.select().from(tenantSubscriptions).where(eq(tenantSubscriptions.id, input.subscriptionId)).limit(1);
    if (!subscription) throw new NotFoundError("Assinatura não encontrada.");
    const [charge] = await tx.insert(platformCharges).values({
      tenantId: subscription.tenantId,
      subscriptionId: subscription.id,
      type: input.type,
      amount: fromCents(amountCents),
      grossAmount: input.grossAmount ? input.grossAmount : null,
      dueDate: input.dueDate,
      description: input.description,
      status: "pending",
    }).returning({ id: platformCharges.id });
    if (!charge) throw new Error("A cobrança não foi criada.");
    await recordAudit(tx, {
      action: "subscription.charge.created",
      entityType: "platform_charge",
      entityId: charge.id,
      tenantId: subscription.tenantId,
      actorUserId: ctx.userId,
      metadata: { type: input.type, amount: fromCents(amountCents), dueDate: input.dueDate },
      meta,
    });
    return charge;
  });
}

export async function settlePlatformCharge(ctx: AuthContext, input: SettleInput, meta: RequestMeta) {
  requirePlatform(ctx);
  requirePermission(ctx, "subscriptions:manage");
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [charge] = await tx.select().from(platformCharges).where(eq(platformCharges.id, input.chargeId)).for("update");
    if (!charge) throw new NotFoundError("Cobrança não encontrada.");
    if (charge.status === "paid" || charge.status === "cancelled") {
      throw new ConflictError("Cobranças pagas ou canceladas não podem ser alteradas.");
    }
    const [updated] = await tx.update(platformCharges).set({
      status: input.status,
      externalReference: input.externalReference || charge.externalReference,
      paidAt: input.status === "paid" ? new Date() : null,
      paidByUserId: input.status === "paid" ? ctx.userId : null,
      updatedAt: new Date(),
    }).where(eq(platformCharges.id, charge.id)).returning();
    if (!updated) throw new Error("A cobrança não foi atualizada.");
    if (input.status === "paid") {
      await tx.update(tenantSubscriptions).set({
        status: "active",
        updatedAt: new Date(),
      }).where(eq(tenantSubscriptions.id, charge.subscriptionId));
    } else if (input.status === "overdue") {
      await tx.update(tenantSubscriptions).set({
        status: "past_due",
        updatedAt: new Date(),
      }).where(eq(tenantSubscriptions.id, charge.subscriptionId));
    }
    await recordAudit(tx, {
      action: "subscription.charge.settled",
      entityType: "platform_charge",
      entityId: charge.id,
      tenantId: charge.tenantId,
      actorUserId: ctx.userId,
      metadata: { status: input.status, externalReference: input.externalReference || null },
      meta,
    });
    return updated;
  });
}
