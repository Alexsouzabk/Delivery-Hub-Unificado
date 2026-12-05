import "server-only";

import { and, asc, eq } from "drizzle-orm";
import { withRls } from "@/db";
import { deliveryZones, orders, posSales, storeSettings, stores } from "@/db/schema";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { requirePermission, requireTenantId, type AuthContext } from "@/lib/permissions";
import { rlsFromContext } from "@/modules/auth/context";
import { dispatchDelivery, getCourierManagementData } from "@/modules/couriers/service";
import { recordAudit, type RequestMeta } from "@/modules/audit/service";
import type { z } from "zod";
import type { createDeliveryZoneSchema, coordinatesSchema, zoneStatusSchema } from "./schemas";
import { haversineDistanceKm, optimizeNearestNeighbor } from "./utils";

type CoordinatesInput = z.infer<typeof coordinatesSchema>;
type CreateZoneInput = z.infer<typeof createDeliveryZoneSchema>;
type ZoneStatusInput = z.infer<typeof zoneStatusSchema>;

async function getStoreScope(ctx: AuthContext) {
  const tenantId = requireTenantId(ctx);
  const [store] = await withRls(rlsFromContext(ctx), (tx) =>
    tx.select({ id: stores.id, name: stores.name })
      .from(stores)
      .where(ctx.storeId ? and(eq(stores.id, ctx.storeId), eq(stores.tenantId, tenantId)) : eq(stores.tenantId, tenantId))
      .orderBy(asc(stores.createdAt))
      .limit(1),
  );
  if (!store) throw new NotFoundError("Loja não encontrada.");
  return { tenantId, storeId: store.id, storeName: store.name };
}

export async function geocodeAddress(address: string): Promise<{ latitude: number; longitude: number; displayName: string } | null> {
  const baseUrl = process.env.GEOCODER_URL || "https://nominatim.openstreetmap.org";
  const url = new URL("/search", baseUrl);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("countrycodes", "br");
  url.searchParams.set("q", address);
  const response = await fetch(url, {
    headers: { "User-Agent": "DeliveryHub/1.0 (logistics)" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) return null;
  const rows = await response.json() as Array<{ lat: string; lon: string; display_name: string }>;
  if (!rows[0]) return null;
  return { latitude: Number(rows[0].lat), longitude: Number(rows[0].lon), displayName: rows[0].display_name };
}

export async function getLogisticsData(ctx: AuthContext) {
  requirePermission(ctx, "couriers:manage");
  const scope = await getStoreScope(ctx);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [settings] = await tx.select().from(storeSettings).where(and(
      eq(storeSettings.tenantId, scope.tenantId),
      eq(storeSettings.storeId, scope.storeId),
    ));
    const zones = await tx.select().from(deliveryZones).where(and(
      eq(deliveryZones.tenantId, scope.tenantId),
      eq(deliveryZones.storeId, scope.storeId),
    )).orderBy(asc(deliveryZones.sortOrder), asc(deliveryZones.name));
    const readyOrders = await tx.select({
      id: orders.id,
      publicNumber: orders.publicNumber,
      customerName: orders.customerName,
      address: orders.deliveryAddress,
    }).from(orders).where(and(
      eq(orders.tenantId, scope.tenantId),
      eq(orders.storeId, scope.storeId),
      eq(orders.status, "awaiting_courier"),
    )).orderBy(asc(orders.createdAt)).limit(20);
    const readySales = await tx.select({
      id: posSales.id,
      publicNumber: posSales.publicNumber,
      customerName: posSales.customerName,
      address: posSales.deliveryAddress,
    }).from(posSales).where(and(
      eq(posSales.tenantId, scope.tenantId),
      eq(posSales.storeId, scope.storeId),
      eq(posSales.saleType, "delivery"),
      eq(posSales.status, "completed"),
      eq(posSales.kitchenStatus, "awaiting_courier"),
    )).orderBy(asc(posSales.createdAt)).limit(20);
    return { ...scope, settings, zones, readyOrders, readySales };
  });
}

export async function saveStoreCoordinates(ctx: AuthContext, input: CoordinatesInput, meta: RequestMeta) {
  requirePermission(ctx, "store_settings:update");
  const scope = await getStoreScope(ctx);
  await withRls(rlsFromContext(ctx), async (tx) => {
    await tx.insert(storeSettings).values({
      tenantId: scope.tenantId,
      storeId: scope.storeId,
      latitude: String(input.latitude),
      longitude: String(input.longitude),
    }).onConflictDoUpdate({
      target: storeSettings.storeId,
      set: { latitude: String(input.latitude), longitude: String(input.longitude), updatedAt: new Date() },
    });
    await recordAudit(tx, {
      action: "logistics.coordinates.updated",
      entityType: "store_settings",
      entityId: scope.storeId,
      tenantId: scope.tenantId,
      storeId: scope.storeId,
      actorUserId: ctx.userId,
      metadata: { latitude: input.latitude, longitude: input.longitude },
      meta,
    });
  });
  return { latitude: input.latitude, longitude: input.longitude };
}

export async function geocodeStore(ctx: AuthContext, meta: RequestMeta) {
  requirePermission(ctx, "store_settings:update");
  const scope = await getStoreScope(ctx);
  const [settings] = await withRls(rlsFromContext(ctx), (tx) =>
    tx.select().from(storeSettings).where(and(
      eq(storeSettings.tenantId, scope.tenantId),
      eq(storeSettings.storeId, scope.storeId),
    )),
  );
  if (!settings) throw new NotFoundError("Configure o endereço da loja antes da geocodificação.");
  const address = [settings.address, settings.city, settings.state, settings.postalCode, "Brasil"].filter(Boolean).join(", ");
  const result = await geocodeAddress(address);
  if (!result) throw new ConflictError("Não foi possível geocodificar o endereço da loja.");
  return saveStoreCoordinates(ctx, { latitude: result.latitude, longitude: result.longitude }, meta);
}

export async function createDeliveryZone(ctx: AuthContext, input: CreateZoneInput, meta: RequestMeta) {
  requirePermission(ctx, "couriers:manage");
  const scope = await getStoreScope(ctx);
  if (input.postalCodePrefixes.length === 0) throw new ConflictError("Informe ao menos um prefixo de CEP.");
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [zone] = await tx.insert(deliveryZones).values({
      tenantId: scope.tenantId,
      storeId: scope.storeId,
      name: input.name,
      postalCodePrefixes: input.postalCodePrefixes,
      baseFee: input.baseFee,
      perKmFee: input.perKmFee,
      maxDistanceKm: input.maxDistanceKm,
      weatherAdjustmentPercent: input.weatherAdjustmentPercent,
      sortOrder: input.sortOrder,
    }).returning({ id: deliveryZones.id });
    if (!zone) throw new Error("A zona não foi criada.");
    await recordAudit(tx, {
      action: "logistics.zone.created",
      entityType: "delivery_zone",
      entityId: zone.id,
      tenantId: scope.tenantId,
      storeId: scope.storeId,
      actorUserId: ctx.userId,
      metadata: { name: input.name, postalCodePrefixes: input.postalCodePrefixes },
      meta,
    });
    return zone;
  });
}

export async function setDeliveryZoneStatus(ctx: AuthContext, input: ZoneStatusInput, meta: RequestMeta) {
  requirePermission(ctx, "couriers:manage");
  const scope = await getStoreScope(ctx);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [zone] = await tx.update(deliveryZones).set({ isActive: input.isActive, updatedAt: new Date() }).where(and(
      eq(deliveryZones.id, input.zoneId),
      eq(deliveryZones.tenantId, scope.tenantId),
      eq(deliveryZones.storeId, scope.storeId),
    )).returning({ id: deliveryZones.id });
    if (!zone) throw new NotFoundError("Zona não encontrada.");
    await recordAudit(tx, {
      action: "logistics.zone.status.updated",
      entityType: "delivery_zone",
      entityId: zone.id,
      tenantId: scope.tenantId,
      storeId: scope.storeId,
      actorUserId: ctx.userId,
      metadata: { isActive: input.isActive },
      meta,
    });
  });
}

export async function getWeather(ctx: AuthContext) {
  requirePermission(ctx, "couriers:manage");
  const scope = await getStoreScope(ctx);
  const [settings] = await withRls(rlsFromContext(ctx), (tx) =>
    tx.select({ latitude: storeSettings.latitude, longitude: storeSettings.longitude }).from(storeSettings).where(and(
      eq(storeSettings.tenantId, scope.tenantId),
      eq(storeSettings.storeId, scope.storeId),
    )),
  );
  if (!settings?.latitude || !settings.longitude) return null;
  const url = new URL(process.env.WEATHER_URL || "https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", settings.latitude);
  url.searchParams.set("longitude", settings.longitude);
  url.searchParams.set("current", "temperature_2m,precipitation,weather_code,wind_speed_10m");
  url.searchParams.set("timezone", "America/Sao_Paulo");
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) return null;
  const data = await response.json() as {
    current?: { temperature_2m?: number; precipitation?: number; weather_code?: number; wind_speed_10m?: number };
  };
  return data.current ?? null;
}

export async function getOptimizedRoute(ctx: AuthContext) {
  requirePermission(ctx, "couriers:manage");
  const data = await getLogisticsData(ctx);
  if (!data.settings?.latitude || !data.settings.longitude) {
    return { route: [], distanceKm: 0, reason: "Configure e geocodifique a localização da loja." };
  }
  const origin = { latitude: Number(data.settings.latitude), longitude: Number(data.settings.longitude) };
  const targets = [
    ...data.readyOrders.map((order) => ({
      targetId: order.id,
      targetType: "order" as const,
      publicNumber: order.publicNumber,
      customerName: order.customerName,
      address: order.address,
    })),
    ...data.readySales.map((sale) => ({
      targetId: sale.id,
      targetType: "pos_sale" as const,
      publicNumber: sale.publicNumber,
      customerName: sale.customerName ?? "Venda delivery",
      address: sale.address,
    })),
  ].slice(0, 10);
  const stops: Array<{ targetId: string; targetType: "order" | "pos_sale"; publicNumber: string; customerName: string; latitude: number; longitude: number }> = [];
  for (const target of targets) {
    const address = target.address;
    const addressText = typeof address === "string"
      ? `${address}, Brasil`
      : [address?.street, address?.number, address?.neighborhood, address?.city, address?.state, address?.postalCode, "Brasil"].filter(Boolean).join(", ");
    const result = await geocodeAddress(addressText);
    if (result) stops.push({ ...target, latitude: result.latitude, longitude: result.longitude });
  }
  if (!stops.length) return { route: [], distanceKm: 0, reason: "Nenhum destino pôde ser geocodificado." };
  const optimized = optimizeNearestNeighbor(origin, stops);
  return { route: optimized.route, distanceKm: Math.round(optimized.distanceKm * 10) / 10, reason: null };
}

export async function autoDistributeReadyDeliveries(ctx: AuthContext, meta: RequestMeta) {
  requirePermission(ctx, "couriers:manage");
  const management = await getCourierManagementData(ctx);
  const couriers = management.couriers.filter((courier) => courier.status === "active" && courier.isOnline);
  if (!couriers.length) throw new ConflictError("Não há motoboys disponíveis.");
  const targets = [
    ...management.readyOrders.map((order) => ({ targetType: "order" as const, targetId: order.id })),
    ...management.readySales.map((sale) => ({ targetType: "pos_sale" as const, targetId: sale.id })),
  ];
  let assigned = 0;
  for (let index = 0; index < targets.length; index++) {
    const target = targets[index];
    if (!target) continue;
    const courier = couriers[index % couriers.length];
    if (!courier) continue;
    await dispatchDelivery(ctx, { ...target, courierId: courier.id }, meta);
    assigned++;
  }
  return { assigned };
}
