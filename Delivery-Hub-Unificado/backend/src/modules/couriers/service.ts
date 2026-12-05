import "server-only";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { and, asc, desc, eq, notExists, notInArray, sql } from "drizzle-orm";
import { withRls, type Tx } from "@/db";
import {
  courierDocuments,
  couriers,
  deliveryJobHistory,
  deliveryJobs,
  notifications,
  orderStatusHistory,
  orders,
  posSaleStatusHistory,
  posSales,
  roles,
  stores,
  storeSettings,
  platformSettings,
  userRoles,
  users,
} from "@/db/schema";
import { ConflictError, NotFoundError, pgErrorCode } from "@/lib/errors";
import { requirePermission, requireTenantId, type AuthContext } from "@/lib/permissions";
import { hashPassword } from "@/lib/security/password";
import { rlsFromContext } from "@/modules/auth/context";
import { recordAudit, type RequestMeta } from "@/modules/audit/service";
import type { z } from "zod";
import type {
  cancelDeliveryJobSchema,
  createCourierSchema,
  courierAccountStatusSchema,
  courierAvailabilitySchema,
  courierDocumentSchema,
  courierJobActionSchema,
  dispatchDeliverySchema,
  reviewCourierDocumentSchema,
} from "./schemas";

type CreateCourierInput = z.infer<typeof createCourierSchema>;
type CourierStatusInput = z.infer<typeof courierAccountStatusSchema>;
type CourierDocumentInput = z.infer<typeof courierDocumentSchema>;
type ReviewDocumentInput = z.infer<typeof reviewCourierDocumentSchema>;
type AvailabilityInput = z.infer<typeof courierAvailabilitySchema>;
type DispatchInput = z.infer<typeof dispatchDeliverySchema>;
type CancelJobInput = z.infer<typeof cancelDeliveryJobSchema>;
type CourierJobActionInput = z.infer<typeof courierJobActionSchema>;
type StoreScope = { tenantId: string; storeId: string; storeName: string };

function toCents(value: string) {
  const match = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) throw new ConflictError("Informe um valor monetário válido.");
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) throw new ConflictError("O valor informado excede o limite permitido.");
  return cents;
}

function fromCents(cents: number) {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

function haversineDistanceKm(origin: { latitude: number; longitude: number }, destination: { latitude: number; longitude: number }) {
  const radians = (value: number) => value * Math.PI / 180;
  const latitude = radians(destination.latitude - origin.latitude);
  const longitude = radians(destination.longitude - origin.longitude);
  const a =
    Math.sin(latitude / 2) ** 2 +
    Math.cos(radians(origin.latitude)) * Math.cos(radians(destination.latitude)) * Math.sin(longitude / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
}

async function geocodeAddress(address: string) {
  const url = new URL("/search", process.env.GEOCODER_URL || "https://nominatim.openstreetmap.org");
  url.searchParams.set("q", address);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("countrycodes", "br");
  const response = await fetch(url, { headers: { "User-Agent": "DeliveryHub/1.0" }, signal: AbortSignal.timeout(8000) });
  if (!response.ok) return null;
  const rows = await response.json() as Array<{ lat: string; lon: string }>;
  if (!rows[0]) return null;
  return { latitude: Number(rows[0].lat), longitude: Number(rows[0].lon) };
}

async function isRaining(latitude: number, longitude: number) {
  const url = new URL(process.env.WEATHER_URL || "https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(latitude));
  url.searchParams.set("longitude", String(longitude));
  url.searchParams.set("current", "precipitation,rain,weather_code");
  url.searchParams.set("timezone", "America/Sao_Paulo");
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) return false;
  const data = await response.json() as { current?: { precipitation?: number; rain?: number; weather_code?: number } };
  const current = data.current;
  return Boolean(current && (
    (current.precipitation ?? 0) > 0 ||
    (current.rain ?? 0) > 0 ||
    (current.weather_code !== undefined && (current.weather_code >= 51 && current.weather_code <= 82 || current.weather_code >= 95))
  ));
}

function generateConfirmationCode() {
  return randomInt(0, 100_000).toString().padStart(5, "0");
}

function hashConfirmationCode(code: string) {
  return createHash("sha256").update(code.trim()).digest("hex");
}

function matchesConfirmationCode(code: string, storedHash: string | null) {
  if (!storedHash) return false;
  const expected = Buffer.from(storedHash, "hex");
  const actual = Buffer.from(hashConfirmationCode(code), "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

async function getStoreScope(ctx: AuthContext): Promise<StoreScope> {
  const tenantId = requireTenantId(ctx);
  const [store] = await withRls(rlsFromContext(ctx), (tx) =>
    tx.select({ id: stores.id, name: stores.name })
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

async function courierWithCurrentDocuments(tx: Tx, courierId: string, scope: StoreScope) {
  const docs = await tx.select({
    documentType: courierDocuments.documentType,
    status: courierDocuments.status,
    expiresAt: courierDocuments.expiresAt,
  }).from(courierDocuments).where(and(
    eq(courierDocuments.courierId, courierId),
    eq(courierDocuments.tenantId, scope.tenantId),
    eq(courierDocuments.storeId, scope.storeId),
  ));
  const today = new Date().toISOString().slice(0, 10);
  const requiredTypes = ["identity", "driver_license", "vehicle"] as const;
  const missing = requiredTypes.filter((type) => {
    const doc = docs.find((entry) => entry.documentType === type);
    return !doc || doc.status !== "approved" || (doc.expiresAt !== null && doc.expiresAt < today);
  });
  if (missing.length) {
    throw new ConflictError("A disponibilidade exige documento de identidade, habilitação e veículo aprovados e dentro da validade.");
  }
}

async function getCourierForUser(ctx: AuthContext) {
  const tenantId = requireTenantId(ctx);
  const [courier] = await withRls(rlsFromContext(ctx), (tx) =>
    tx.select().from(couriers).where(and(
      eq(couriers.userId, ctx.userId),
      eq(couriers.tenantId, tenantId),
    )).limit(1),
  );
  if (!courier) throw new NotFoundError("Cadastro de motoboy não encontrado. Peça à loja para verificar seu acesso.");
  return courier;
}

async function loadJobTargets(tx: Tx, tenantId: string, storeId: string, courierId?: string) {
  const filters = [eq(deliveryJobs.tenantId, tenantId), eq(deliveryJobs.storeId, storeId)];
  if (courierId) filters.push(eq(deliveryJobs.courierId, courierId));
  return tx.select({
    job: {
      id: deliveryJobs.id,
      courierId: deliveryJobs.courierId,
      orderId: deliveryJobs.orderId,
      posSaleId: deliveryJobs.posSaleId,
      status: deliveryJobs.status,
      earningAmount: deliveryJobs.earningAmount,
      recipientName: deliveryJobs.recipientName,
      createdAt: deliveryJobs.createdAt,
      updatedAt: deliveryJobs.updatedAt,
      acceptedAt: deliveryJobs.acceptedAt,
      pickedUpAt: deliveryJobs.pickedUpAt,
      inTransitAt: deliveryJobs.inTransitAt,
      deliveredAt: deliveryJobs.deliveredAt,
      declinedAt: deliveryJobs.declinedAt,
    },
    orderNumber: orders.publicNumber,
    orderCustomerName: orders.customerName,
    orderCustomerPhone: orders.customerPhone,
    orderAddress: orders.deliveryAddress,
    saleNumber: posSales.publicNumber,
    saleCustomerName: posSales.customerName,
    saleCustomerPhone: posSales.customerPhone,
    saleAddress: posSales.deliveryAddress,
  }).from(deliveryJobs)
    .leftJoin(orders, eq(orders.id, deliveryJobs.orderId))
    .leftJoin(posSales, eq(posSales.id, deliveryJobs.posSaleId))
    .where(and(...filters))
    .orderBy(desc(deliveryJobs.createdAt))
    .limit(100);
}

export async function getCourierManagementData(ctx: AuthContext) {
  requirePermission(ctx, "couriers:manage");
  const scope = await getStoreScope(ctx);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const courierRows = await tx.select({
        id: couriers.id,
        userId: couriers.userId,
        name: users.name,
        email: users.email,
        phone: couriers.phone,
        type: couriers.type,
        status: users.status,
        isOnline: couriers.isOnline,
        createdAt: couriers.createdAt,
      }).from(couriers)
        .innerJoin(users, eq(users.id, couriers.userId))
        .where(and(eq(couriers.tenantId, scope.tenantId), eq(couriers.storeId, scope.storeId)))
        .orderBy(asc(users.name));
    const documents = await tx.select().from(courierDocuments).where(and(
        eq(courierDocuments.tenantId, scope.tenantId),
        eq(courierDocuments.storeId, scope.storeId),
      )).orderBy(desc(courierDocuments.createdAt));
    const jobs = await loadJobTargets(tx, scope.tenantId, scope.storeId);
    const readyOrders = await tx.select({
        id: orders.id,
        publicNumber: orders.publicNumber,
        customerName: orders.customerName,
        createdAt: orders.createdAt,
      }).from(orders).where(and(
        eq(orders.tenantId, scope.tenantId),
        eq(orders.storeId, scope.storeId),
        eq(orders.status, "awaiting_courier"),
        eq(orders.paymentStatus, "paid"),
        notExists(tx.select({ id: deliveryJobs.id }).from(deliveryJobs).where(and(
          eq(deliveryJobs.orderId, orders.id),
          notInArray(deliveryJobs.status, ["declined", "cancelled"]),
        ))),
      )).orderBy(asc(orders.createdAt)).limit(100);
    const preparingOrders = await tx.select({
        id: orders.id,
        publicNumber: orders.publicNumber,
        customerName: orders.customerName,
        createdAt: orders.createdAt,
      }).from(orders).where(and(
        eq(orders.tenantId, scope.tenantId),
        eq(orders.storeId, scope.storeId),
        eq(orders.status, "preparing"),
        eq(orders.paymentStatus, "paid"),
        notExists(tx.select({ id: deliveryJobs.id }).from(deliveryJobs).where(and(
          eq(deliveryJobs.orderId, orders.id),
          notInArray(deliveryJobs.status, ["declined", "cancelled"]),
        ))),
      )).orderBy(asc(orders.createdAt)).limit(100);
    const readySales = await tx.select({
        id: posSales.id,
        publicNumber: posSales.publicNumber,
        customerName: posSales.customerName,
        createdAt: posSales.createdAt,
      }).from(posSales).where(and(
        eq(posSales.tenantId, scope.tenantId),
        eq(posSales.storeId, scope.storeId),
        eq(posSales.saleType, "delivery"),
        eq(posSales.status, "completed"),
        eq(posSales.kitchenStatus, "awaiting_courier"),
        notExists(tx.select({ id: deliveryJobs.id }).from(deliveryJobs).where(and(
          eq(deliveryJobs.posSaleId, posSales.id),
          notInArray(deliveryJobs.status, ["declined", "cancelled"]),
        ))),
      )).orderBy(asc(posSales.createdAt)).limit(100);
    return { ...scope, couriers: courierRows, documents, jobs, readyOrders, preparingOrders, readySales };
  });
}

export async function autoDispatchPreparingOrders(ctx: AuthContext, meta: RequestMeta) {
  requirePermission(ctx, "orders:update");
  const dispatchContext: AuthContext = {
    ...ctx,
    permissions: new Set([...ctx.permissions, "couriers:manage"]),
  };
  const management = await getCourierManagementData(dispatchContext);
  const couriers = management.couriers.filter((courier) => courier.status === "active" && courier.isOnline);
  const targets = [
    ...management.preparingOrders,
    ...management.readyOrders,
  ];
  let assigned = 0;
  for (const order of targets) {
    const courier = couriers.shift();
    if (!courier) break;
    try {
      await dispatchDelivery(dispatchContext, { targetType: "order", targetId: order.id, courierId: courier.id }, meta);
      assigned++;
    } catch (error) {
      if (!(error instanceof ConflictError)) throw error;
    }
  }
  return assigned;
}

export async function createCourier(ctx: AuthContext, input: CreateCourierInput, meta: RequestMeta) {
  requirePermission(ctx, "couriers:manage");
  const scope = await getStoreScope(ctx);
  const passwordHash = await hashPassword(input.password);
  const roleKey = input.type === "own" ? "courier_own" : "courier_third_party";
  try {
    return await withRls(rlsFromContext(ctx), async (tx) => {
      const [existing] = await tx.select({ id: users.id }).from(users)
        .where(sql`lower(${users.email}) = ${input.email}`).limit(1);
      if (existing) throw new ConflictError("Já existe um usuário com esse e-mail.");
      const [role] = await tx.select({ id: roles.id }).from(roles).where(eq(roles.key, roleKey)).limit(1);
      if (!role) throw new NotFoundError("Papel de motoboy não encontrado. Sincronize os papéis do sistema.");
      const [user] = await tx.insert(users).values({
        name: input.name.trim(),
        email: input.email,
        passwordHash,
      }).returning({ id: users.id });
      if (!user) throw new Error("O banco não retornou o motoboy criado.");
      await tx.insert(userRoles).values({
        userId: user.id,
        roleId: role.id,
        tenantId: scope.tenantId,
        storeId: scope.storeId,
      });
      const [courier] = await tx.insert(couriers).values({
        tenantId: scope.tenantId,
        storeId: scope.storeId,
        userId: user.id,
        type: input.type,
        phone: input.phone.trim(),
      }).returning({ id: couriers.id });
      if (!courier) throw new Error("O banco não retornou o cadastro do motoboy.");
      await recordAudit(tx, {
        action: "courier.created",
        entityType: "courier",
        entityId: courier.id,
        tenantId: scope.tenantId,
        storeId: scope.storeId,
        actorUserId: ctx.userId,
        metadata: { type: input.type, email: input.email },
        meta,
      });
      return courier;
    });
  } catch (error) {
    if (pgErrorCode(error) === "23505") throw new ConflictError("Já existe um usuário com esse e-mail ou cadastro de motoboy.");
    throw error;
  }
}

export async function setCourierAccountStatus(ctx: AuthContext, input: CourierStatusInput, meta: RequestMeta) {
  requirePermission(ctx, "couriers:manage");
  const scope = await getStoreScope(ctx);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [courier] = await tx.select({ id: couriers.id, userId: couriers.userId }).from(couriers).where(and(
      eq(couriers.id, input.courierId),
      eq(couriers.tenantId, scope.tenantId),
      eq(couriers.storeId, scope.storeId),
    )).limit(1);
    if (!courier) throw new NotFoundError("Motoboy não encontrado nesta loja.");
    if (courier.userId === ctx.userId && input.status === "disabled") {
      throw new ConflictError("Você não pode desativar o próprio acesso.");
    }
    if (input.status === "disabled") {
      const activeJobs = await tx.select().from(deliveryJobs).where(and(
        eq(deliveryJobs.courierId, courier.id),
        notInArray(deliveryJobs.status, ["delivered", "declined", "cancelled"]),
      )).for("update");
      if (activeJobs.some((job) => job.status === "picked_up" || job.status === "in_transit")) {
        throw new ConflictError("O motoboy tem uma entrega em andamento. Aguarde a conclusão antes de desativar o acesso.");
      }
      for (const job of activeJobs) {
        await tx.update(deliveryJobs).set({ status: "cancelled", updatedAt: new Date() })
          .where(and(eq(deliveryJobs.id, job.id), eq(deliveryJobs.status, job.status)));
        await tx.insert(deliveryJobHistory).values({
          jobId: job.id,
          tenantId: scope.tenantId,
          storeId: scope.storeId,
          fromStatus: job.status,
          toStatus: "cancelled",
          changedByUserId: ctx.userId,
          note: "Acesso do motoboy desativado pela loja.",
        });
      }
    }
    const [updated] = await tx.update(users).set({ status: input.status, updatedAt: new Date() })
      .where(eq(users.id, courier.userId)).returning({ id: users.id });
    if (!updated) throw new NotFoundError("Conta do motoboy não encontrada.");
    if (input.status === "disabled") {
      await tx.update(couriers).set({ isOnline: false, updatedAt: new Date() }).where(eq(couriers.id, courier.id));
    }
    await recordAudit(tx, {
      action: `courier.account.${input.status}`,
      entityType: "courier",
      entityId: courier.id,
      tenantId: scope.tenantId,
      storeId: scope.storeId,
      actorUserId: ctx.userId,
      metadata: { status: input.status },
      meta,
    });
  });
}

export async function getCourierPageData(ctx: AuthContext) {
  requirePermission(ctx, "courier:read");
  const courier = await getCourierForUser(ctx);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const profile = await tx.select({
        id: couriers.id,
        type: couriers.type,
        phone: couriers.phone,
        status: couriers.status,
        isOnline: couriers.isOnline,
        userStatus: users.status,
        storeName: stores.name,
      }).from(couriers)
        .innerJoin(users, eq(users.id, couriers.userId))
        .innerJoin(stores, and(eq(stores.id, couriers.storeId), eq(stores.tenantId, couriers.tenantId)))
        .where(eq(couriers.id, courier.id)).limit(1);
    const documents = await tx.select().from(courierDocuments)
        .where(eq(courierDocuments.courierId, courier.id))
        .orderBy(asc(courierDocuments.documentType));
    const jobs = await loadJobTargets(tx, courier.tenantId, courier.storeId, courier.id);
    const totals = await tx.select({
        total: sql<string>`coalesce(sum(${deliveryJobs.earningAmount}), 0)::text`,
        completed: sql<number>`count(*) filter (where ${deliveryJobs.status} = 'delivered')::int`,
      }).from(deliveryJobs).where(and(
        eq(deliveryJobs.courierId, courier.id),
        eq(deliveryJobs.tenantId, courier.tenantId),
        eq(deliveryJobs.storeId, courier.storeId),
        eq(deliveryJobs.status, "delivered"),
      ));
    return { profile: profile[0] ?? null, documents, jobs, earnings: totals[0] ?? { total: "0", completed: 0 } };
  });
}

export async function submitCourierDocument(ctx: AuthContext, input: CourierDocumentInput, meta: RequestMeta) {
  requirePermission(ctx, "courier:read");
  const courier = await getCourierForUser(ctx);
  if (input.expiresAt && input.expiresAt < new Date().toISOString().slice(0, 10)) {
    throw new ConflictError("A validade do documento deve ser hoje ou uma data futura.");
  }
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [existing] = await tx.select({ id: courierDocuments.id }).from(courierDocuments).where(and(
      eq(courierDocuments.courierId, courier.id),
      eq(courierDocuments.documentType, input.documentType),
    )).limit(1);
    let documentId: string;
    if (existing) {
      const [updated] = await tx.update(courierDocuments).set({
        documentReference: input.documentReference.trim(),
        expiresAt: input.expiresAt || null,
        status: "pending",
        reviewNote: null,
        reviewedByUserId: null,
        reviewedAt: null,
        submittedByUserId: ctx.userId,
        updatedAt: new Date(),
      }).where(eq(courierDocuments.id, existing.id)).returning({ id: courierDocuments.id });
      if (!updated) throw new NotFoundError("Documento não encontrado.");
      documentId = updated.id;
    } else {
      const [created] = await tx.insert(courierDocuments).values({
        courierId: courier.id,
        tenantId: courier.tenantId,
        storeId: courier.storeId,
        documentType: input.documentType,
        documentReference: input.documentReference.trim(),
        expiresAt: input.expiresAt || null,
        submittedByUserId: ctx.userId,
      }).returning({ id: courierDocuments.id });
      if (!created) throw new Error("O banco não retornou o documento enviado.");
      documentId = created.id;
    }
    await recordAudit(tx, {
      action: "courier.document.submitted",
      entityType: "courier_document",
      entityId: documentId,
      tenantId: courier.tenantId,
      storeId: courier.storeId,
      actorUserId: ctx.userId,
      metadata: { documentType: input.documentType, expiresAt: input.expiresAt || null },
      meta,
    });
    return { id: documentId };
  });
}

export async function reviewCourierDocument(ctx: AuthContext, input: ReviewDocumentInput, meta: RequestMeta) {
  requirePermission(ctx, "couriers:manage");
  const scope = await getStoreScope(ctx);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [document] = await tx.select().from(courierDocuments).where(and(
      eq(courierDocuments.id, input.documentId),
      eq(courierDocuments.tenantId, scope.tenantId),
      eq(courierDocuments.storeId, scope.storeId),
    )).for("update").limit(1);
    if (!document) throw new NotFoundError("Documento não encontrado.");
    if (document.status !== "pending") throw new ConflictError("Este documento já foi revisado; o motoboy precisa enviá-lo novamente para uma nova análise.");
    if (input.status === "approved" && document.expiresAt && document.expiresAt < new Date().toISOString().slice(0, 10)) {
      throw new ConflictError("Não é possível aprovar um documento vencido.");
    }
    const now = new Date();
    const [updated] = await tx.update(courierDocuments).set({
      status: input.status,
      reviewNote: input.reviewNote.trim() || null,
      reviewedByUserId: ctx.userId,
      reviewedAt: now,
      updatedAt: now,
    }).where(and(eq(courierDocuments.id, document.id), eq(courierDocuments.status, "pending")))
      .returning({ id: courierDocuments.id });
    if (!updated) throw new ConflictError("O documento foi revisado por outra pessoa. Atualize a tela.");
    await recordAudit(tx, {
      action: `courier.document.${input.status}`,
      entityType: "courier_document",
      entityId: document.id,
      tenantId: scope.tenantId,
      storeId: scope.storeId,
      actorUserId: ctx.userId,
      metadata: { documentType: document.documentType, note: input.reviewNote.trim() || null },
      meta,
    });
  });
}

export async function setCourierAvailability(ctx: AuthContext, input: AvailabilityInput, meta: RequestMeta) {
  requirePermission(ctx, "courier:availability");
  const courier = await getCourierForUser(ctx);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [user] = await tx.select({ status: users.status }).from(users).where(eq(users.id, courier.userId)).limit(1);
    if (user?.status !== "active") throw new ConflictError("Sua conta está desativada. Fale com a loja.");
    if (input.isOnline) {
      if (courier.status !== "active") throw new ConflictError("Seu cadastro está suspenso. Fale com a loja.");
      await courierWithCurrentDocuments(tx, courier.id, {
        tenantId: courier.tenantId,
        storeId: courier.storeId,
        storeName: "",
      });
      const [activeJob] = await tx.select({ id: deliveryJobs.id }).from(deliveryJobs).where(and(
        eq(deliveryJobs.courierId, courier.id),
        notInArray(deliveryJobs.status, ["delivered", "declined", "cancelled"]),
      )).limit(1);
      if (activeJob) throw new ConflictError("Conclua ou recuse a corrida atual antes de ficar disponível novamente.");
    }
    const [updated] = await tx.update(couriers).set({
      isOnline: input.isOnline,
      updatedAt: new Date(),
    }).where(eq(couriers.id, courier.id)).returning({ id: couriers.id });
    if (!updated) throw new NotFoundError("Cadastro de motoboy não encontrado.");
    await recordAudit(tx, {
      action: input.isOnline ? "courier.availability.online" : "courier.availability.offline",
      entityType: "courier",
      entityId: courier.id,
      tenantId: courier.tenantId,
      storeId: courier.storeId,
      actorUserId: ctx.userId,
      meta,
    });
  });
}

export async function dispatchDelivery(ctx: AuthContext, input: DispatchInput, meta: RequestMeta) {
  requirePermission(ctx, "couriers:manage");
  const scope = await getStoreScope(ctx);
  const code = input.targetType === "pos_sale" ? generateConfirmationCode() : null;
  let targetAddress = "";
  try {
    return await withRls(rlsFromContext(ctx), async (tx) => {
      const [courier] = await tx.select({
        id: couriers.id,
        isOnline: couriers.isOnline,
        status: couriers.status,
        userId: couriers.userId,
      }).from(couriers).innerJoin(users, eq(users.id, couriers.userId)).where(and(
        eq(couriers.id, input.courierId),
        eq(couriers.tenantId, scope.tenantId),
        eq(couriers.storeId, scope.storeId),
        eq(users.status, "active"),
      )).for("update").limit(1);
      if (!courier) throw new NotFoundError("Motoboy ativo não encontrado nesta loja.");
      if (!courier.isOnline || courier.status !== "active") throw new ConflictError("O motoboy precisa estar ativo e disponível para receber uma corrida.");
      await courierWithCurrentDocuments(tx, courier.id, scope);
      const [activeJob] = await tx.select({ id: deliveryJobs.id }).from(deliveryJobs).where(and(
        eq(deliveryJobs.courierId, courier.id),
        notInArray(deliveryJobs.status, ["delivered", "declined", "cancelled"]),
      )).limit(1);
      if (activeJob) throw new ConflictError("Este motoboy já tem uma corrida ativa.");

      if (input.targetType === "order") {
        const [order] = await tx.select({
          id: orders.id,
          status: orders.status,
          paymentStatus: orders.paymentStatus,
          deliveryAddress: orders.deliveryAddress,
        }).from(orders).where(and(
          eq(orders.id, input.targetId),
          eq(orders.tenantId, scope.tenantId),
          eq(orders.storeId, scope.storeId),
        )).for("update").limit(1);
        if (!order) throw new NotFoundError("Pedido não encontrado nesta loja.");
        if (order.paymentStatus !== "paid") throw new ConflictError("O pagamento precisa estar confirmado antes de despachar a corrida.");
        if (order.status !== "preparing" && order.status !== "awaiting_courier") {
          throw new ConflictError("O pedido precisa estar em preparo ou aguardando motoboy.");
        }
        targetAddress = `${order.deliveryAddress.street}, ${order.deliveryAddress.number}, ${order.deliveryAddress.neighborhood}, ${order.deliveryAddress.city}/${order.deliveryAddress.state}, ${order.deliveryAddress.postalCode}, Brasil`;
      } else {
        const [sale] = await tx.select({
          id: posSales.id,
          kitchenStatus: posSales.kitchenStatus,
          saleType: posSales.saleType,
          status: posSales.status,
          deliveryAddress: posSales.deliveryAddress,
        }).from(posSales).where(and(
          eq(posSales.id, input.targetId),
          eq(posSales.tenantId, scope.tenantId),
          eq(posSales.storeId, scope.storeId),
        )).for("update").limit(1);
        if (!sale) throw new NotFoundError("Venda do PDV não encontrada nesta loja.");
        if (sale.status !== "completed" || sale.saleType !== "delivery" || sale.kitchenStatus !== "awaiting_courier") {
          throw new ConflictError("A venda precisa ser delivery, estar concluída e aguardando motoboy no KDS.");
        }
        targetAddress = `${sale.deliveryAddress}, Brasil`;
      }

      const [settings] = await tx.select().from(storeSettings).where(and(
        eq(storeSettings.tenantId, scope.tenantId),
        eq(storeSettings.storeId, scope.storeId),
      )).limit(1);
      const [rates] = await tx.select().from(platformSettings).limit(1);
      const normalRateCents = toCents(rates?.normalCourierPerKm ?? "3.00");
      const rainyRateCents = toCents(rates?.rainyCourierPerKm ?? "6.00");
      let distanceKm = 1;
      let rainy = false;
      if (settings?.latitude && settings.longitude) {
        const origin = { latitude: Number(settings.latitude), longitude: Number(settings.longitude) };
        const destination = await geocodeAddress(targetAddress);
        if (destination) {
          distanceKm = Math.max(1, Math.ceil(haversineDistanceKm(origin, destination)));
        }
        rainy = await isRaining(origin.latitude, origin.longitude);
      }
      const earningCents = distanceKm * (rainy ? rainyRateCents : normalRateCents);

      const [job] = await tx.insert(deliveryJobs).values({
        tenantId: scope.tenantId,
        storeId: scope.storeId,
        courierId: courier.id,
        orderId: input.targetType === "order" ? input.targetId : null,
        posSaleId: input.targetType === "pos_sale" ? input.targetId : null,
        earningAmount: fromCents(earningCents),
        confirmationCodeHash: code ? hashConfirmationCode(code) : null,
        assignedByUserId: ctx.userId,
      }).returning({ id: deliveryJobs.id });
      if (!job) throw new Error("O banco não retornou a corrida criada.");
      await tx.update(couriers).set({ isOnline: false, updatedAt: new Date() }).where(eq(couriers.id, courier.id));
      await tx.insert(deliveryJobHistory).values({
        jobId: job.id,
        tenantId: scope.tenantId,
        storeId: scope.storeId,
        fromStatus: null,
        toStatus: "offered",
        changedByUserId: ctx.userId,
      });
      await recordAudit(tx, {
        action: "courier.delivery.offered",
        entityType: "delivery_job",
        entityId: job.id,
        tenantId: scope.tenantId,
        storeId: scope.storeId,
        actorUserId: ctx.userId,
        metadata: {
          targetType: input.targetType,
          targetId: input.targetId,
          courierId: courier.id,
          earningAmount: fromCents(earningCents),
          distanceKm,
          rainy,
          normalRatePerKm: fromCents(normalRateCents),
          rainyRatePerKm: fromCents(rainyRateCents),
        },
        meta,
      });
      return { id: job.id, confirmationCode: code };
    });
  } catch (error) {
    if (pgErrorCode(error) === "23505") throw new ConflictError("O pedido já tem uma corrida ativa ou o motoboy recebeu outra oferta.");
    throw error;
  }
}

export async function cancelDeliveryJob(ctx: AuthContext, input: CancelJobInput, meta: RequestMeta) {
  requirePermission(ctx, "couriers:manage");
  const scope = await getStoreScope(ctx);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [job] = await tx.select().from(deliveryJobs).where(and(
      eq(deliveryJobs.id, input.jobId),
      eq(deliveryJobs.tenantId, scope.tenantId),
      eq(deliveryJobs.storeId, scope.storeId),
    )).for("update").limit(1);
    if (!job) throw new NotFoundError("Corrida não encontrada.");
    if (job.status !== "offered" && job.status !== "accepted") {
      throw new ConflictError("Só é possível cancelar uma oferta ainda não coletada.");
    }
    const [updated] = await tx.update(deliveryJobs).set({
      status: "cancelled",
      updatedAt: new Date(),
    }).where(and(eq(deliveryJobs.id, job.id), eq(deliveryJobs.status, job.status)))
      .returning({ id: deliveryJobs.id });
    if (!updated) throw new ConflictError("A corrida foi atualizada por outra pessoa. Atualize a tela.");
    await tx.insert(deliveryJobHistory).values({
      jobId: job.id,
      tenantId: scope.tenantId,
      storeId: scope.storeId,
      fromStatus: job.status,
      toStatus: "cancelled",
      changedByUserId: ctx.userId,
      note: "Cancelada pela loja antes da coleta.",
    });
    await recordAudit(tx, {
      action: "courier.delivery.cancelled",
      entityType: "delivery_job",
      entityId: job.id,
      tenantId: scope.tenantId,
      storeId: scope.storeId,
      actorUserId: ctx.userId,
      meta,
    });
  });
}

async function updateTargetStatus(
  tx: Tx,
  job: typeof deliveryJobs.$inferSelect,
  nextStatus: "picked_up" | "in_transit" | "delivered",
  actorUserId: string,
) {
  const previousStatus = nextStatus === "picked_up" ? "awaiting_courier" : nextStatus === "in_transit" ? "picked_up" : "in_transit";
  if (job.orderId) {
    const [order] = await tx.select({
      id: orders.id,
      storeId: orders.storeId,
      tenantId: orders.tenantId,
      status: orders.status,
      publicNumber: orders.publicNumber,
      customerUserId: orders.customerUserId,
    }).from(orders).where(and(
      eq(orders.id, job.orderId),
      eq(orders.tenantId, job.tenantId),
      eq(orders.storeId, job.storeId),
    )).for("update").limit(1);
    if (!order || order.status !== previousStatus) {
      throw new ConflictError("O pedido não está na etapa esperada para atualizar a entrega.");
    }
    const now = new Date();
    const [updated] = await tx.update(orders).set({
      status: nextStatus,
      statusUpdatedAt: now,
      updatedAt: now,
    }).where(and(
      eq(orders.id, order.id),
      eq(orders.status, previousStatus),
    )).returning({ id: orders.id });
    if (!updated) throw new ConflictError("O pedido foi atualizado por outra pessoa. Atualize a tela.");
    await tx.insert(orderStatusHistory).values({
      orderId: order.id,
      tenantId: job.tenantId,
      storeId: job.storeId,
      fromStatus: previousStatus,
      toStatus: nextStatus,
      changedByUserId: actorUserId,
    });
    const message = nextStatus === "picked_up"
      ? `O motoboy retirou o pedido ${order.publicNumber}.`
      : nextStatus === "in_transit"
        ? `O pedido ${order.publicNumber} está a caminho.`
        : `O pedido ${order.publicNumber} foi entregue.`;
    await tx.insert(notifications).values([
      { tenantId: job.tenantId, storeId: job.storeId, orderId: order.id, recipientUserId: order.customerUserId, title: "Atualização da entrega", body: message },
      { tenantId: job.tenantId, storeId: job.storeId, orderId: order.id, title: `Pedido ${order.publicNumber}`, body: message },
    ]);
  } else if (job.posSaleId) {
    const [sale] = await tx.select({
      id: posSales.id,
      kitchenStatus: posSales.kitchenStatus,
    }).from(posSales).where(and(
      eq(posSales.id, job.posSaleId),
      eq(posSales.tenantId, job.tenantId),
      eq(posSales.storeId, job.storeId),
      eq(posSales.status, "completed"),
    )).for("update").limit(1);
    if (!sale || sale.kitchenStatus !== previousStatus) {
      throw new ConflictError("A venda não está na etapa esperada para atualizar a entrega.");
    }
    const now = new Date();
    const [updated] = await tx.update(posSales).set({
      kitchenStatus: nextStatus,
      statusUpdatedAt: now,
      updatedAt: now,
    }).where(and(eq(posSales.id, sale.id), eq(posSales.kitchenStatus, previousStatus)))
      .returning({ id: posSales.id });
    if (!updated) throw new ConflictError("A venda foi atualizada por outra pessoa. Atualize a tela.");
    await tx.insert(posSaleStatusHistory).values({
      saleId: sale.id,
      tenantId: job.tenantId,
      storeId: job.storeId,
      fromStatus: previousStatus,
      toStatus: nextStatus,
      changedByUserId: actorUserId,
    });
  }
}

export async function performCourierJobAction(ctx: AuthContext, input: CourierJobActionInput, meta: RequestMeta) {
  requirePermission(ctx, "courier:deliver");
  const courier = await getCourierForUser(ctx);
  const failure = await withRls(rlsFromContext(ctx), async (tx) => {
    const [job] = await tx.select().from(deliveryJobs).where(and(
      eq(deliveryJobs.id, input.jobId),
      eq(deliveryJobs.courierId, courier.id),
      eq(deliveryJobs.tenantId, courier.tenantId),
      eq(deliveryJobs.storeId, courier.storeId),
    )).for("update").limit(1);
    if (!job) throw new NotFoundError("Corrida não encontrada.");

    if (input.action === "accept" || input.action === "decline") {
      if (job.status !== "offered") throw new ConflictError("Esta oferta não está mais disponível.");
      const nextStatus = input.action === "accept" ? "accepted" : "declined";
      const now = new Date();
      const [updated] = await tx.update(deliveryJobs).set({
        status: nextStatus,
        acceptedAt: input.action === "accept" ? now : null,
        declinedAt: input.action === "decline" ? now : null,
        updatedAt: now,
      }).where(and(eq(deliveryJobs.id, job.id), eq(deliveryJobs.status, "offered")))
        .returning({ id: deliveryJobs.id });
      if (!updated) throw new ConflictError("A oferta foi atualizada por outra pessoa. Atualize a tela.");
      await tx.insert(deliveryJobHistory).values({
        jobId: job.id,
        tenantId: job.tenantId,
        storeId: job.storeId,
        fromStatus: "offered",
        toStatus: nextStatus,
        changedByUserId: ctx.userId,
      });
      if (job.orderId && input.action === "accept") {
        const [order] = await tx.select({ publicNumber: orders.publicNumber, customerUserId: orders.customerUserId }).from(orders)
          .where(eq(orders.id, job.orderId)).limit(1);
        if (order) {
          await tx.insert(notifications).values({
            tenantId: job.tenantId,
            storeId: job.storeId,
            orderId: job.orderId,
            recipientUserId: order.customerUserId,
            title: "Motoboy a caminho da loja",
            body: `Um motoboy aceitou a entrega do pedido ${order.publicNumber}.`,
          });
        }
      }
      await recordAudit(tx, {
        action: `courier.delivery.${nextStatus}`,
        entityType: "delivery_job",
        entityId: job.id,
        tenantId: job.tenantId,
        storeId: job.storeId,
        actorUserId: ctx.userId,
        meta,
      });
      return null;
    }

    const transitions = {
      pickup: { from: "accepted", to: "picked_up" },
      transit: { from: "picked_up", to: "in_transit" },
      deliver: { from: "in_transit", to: "delivered" },
    } as const;
    const transition = transitions[input.action];
    if (!transition || job.status !== transition.from) {
      throw new ConflictError("A etapa da corrida mudou. Atualize a tela e tente novamente.");
    }
    let recipientName: string | null = null;
    if (input.action === "deliver") {
      if (!input.recipientName.trim()) throw new ConflictError("Informe o nome de quem recebeu o pedido.");
      if (job.confirmationCodeLockedAt) throw new ConflictError("O código foi bloqueado após tentativas inválidas. Fale com a loja.");
      if (!matchesConfirmationCode(input.confirmationCode, job.confirmationCodeHash)) {
        const attempts = job.confirmationCodeAttempts + 1;
        const now = new Date();
        await tx.update(deliveryJobs).set({
          confirmationCodeAttempts: attempts,
          confirmationCodeLockedAt: attempts >= 5 ? now : null,
          updatedAt: now,
        }).where(eq(deliveryJobs.id, job.id));
        await recordAudit(tx, {
          action: "courier.delivery.confirmation_failed",
          entityType: "delivery_job",
          entityId: job.id,
          tenantId: job.tenantId,
          storeId: job.storeId,
          actorUserId: ctx.userId,
          metadata: { attempts },
          meta,
        });
        return { error: attempts >= 5
          ? "Código incorreto. A entrega foi bloqueada após cinco tentativas; fale com a loja."
          : `Código incorreto. Restam ${5 - attempts} tentativas.` };
      }
      recipientName = input.recipientName.trim();
    }
    const now = new Date();
    await updateTargetStatus(tx, job, transition.to, ctx.userId);
    const pickupCode = input.action === "pickup" && job.orderId ? generateConfirmationCode() : null;
    const [updated] = await tx.update(deliveryJobs).set({
      status: transition.to,
      ...(input.action === "pickup" ? { pickedUpAt: now } : {}),
      ...(pickupCode ? { confirmationCodeHash: hashConfirmationCode(pickupCode), confirmationCodeAttempts: 0, confirmationCodeLockedAt: null } : {}),
      ...(input.action === "transit" ? { inTransitAt: now } : {}),
      ...(input.action === "deliver" ? { deliveredAt: now, recipientName } : {}),
      updatedAt: now,
    }).where(and(eq(deliveryJobs.id, job.id), eq(deliveryJobs.status, transition.from)))
      .returning({ id: deliveryJobs.id });
    if (!updated) throw new ConflictError("A corrida foi atualizada por outra pessoa. Atualize a tela.");
    if (pickupCode && job.orderId) {
      const [order] = await tx.select({ publicNumber: orders.publicNumber, customerUserId: orders.customerUserId }).from(orders)
        .where(eq(orders.id, job.orderId)).limit(1);
      if (!order) throw new NotFoundError("Pedido da corrida não encontrado.");
      await tx.insert(notifications).values({
        tenantId: job.tenantId,
        storeId: job.storeId,
        orderId: job.orderId,
        recipientUserId: order.customerUserId,
        title: "Código de confirmação da entrega",
        body: `O motoboy retirou o pedido ${order.publicNumber}. Seu código de entrega é ${pickupCode}; informe-o ao motoboy somente quando receber o pedido.`,
      });
    }
    await tx.insert(deliveryJobHistory).values({
      jobId: job.id,
      tenantId: job.tenantId,
      storeId: job.storeId,
      fromStatus: transition.from,
      toStatus: transition.to,
      changedByUserId: ctx.userId,
      note: input.action === "deliver" ? `Recebido por ${recipientName}` : null,
    });
    await recordAudit(tx, {
      action: `courier.delivery.${transition.to}`,
      entityType: "delivery_job",
      entityId: job.id,
      tenantId: job.tenantId,
      storeId: job.storeId,
      actorUserId: ctx.userId,
      metadata: input.action === "deliver" ? { recipientName } : undefined,
      meta,
    });
    return null;
  });
  if (failure?.error) throw new ConflictError(failure.error);
}
