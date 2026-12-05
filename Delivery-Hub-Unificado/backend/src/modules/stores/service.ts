import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { withRls } from "@/db";
import { categories, products, storeCategories, storeSettings, stores } from "@/db/schema";
import { ConflictError, NotFoundError, pgErrorCode } from "@/lib/errors";
import { requirePermission, requirePlatform, requireTenantId, type AuthContext } from "@/lib/permissions";
import { recordAudit, type RequestMeta } from "@/modules/audit/service";
import { rlsFromContext } from "@/modules/auth/context";
import type { StoreSettingsInput } from "./schemas";

async function getContextStore(ctx: AuthContext) {
  const tenantId = requireTenantId(ctx);
  const [store] = await withRls(rlsFromContext(ctx), (tx) =>
    tx
      .select({ id: stores.id, name: stores.name, slug: stores.slug, status: stores.status })
      .from(stores)
      .where(ctx.storeId ? and(eq(stores.id, ctx.storeId), eq(stores.tenantId, tenantId)) : eq(stores.tenantId, tenantId))
      .limit(1),
  );
  if (!store) throw new NotFoundError("Loja não encontrada.");
  return { tenantId, store };
}

export async function reviewStore(
  ctx: AuthContext,
  storeId: string,
  status: "approved" | "suspended",
  meta: RequestMeta,
) {
  requirePlatform(ctx);
  requirePermission(ctx, "stores:approve");
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [store] = await tx
      .update(stores)
      .set({ status, updatedAt: new Date() })
      .where(eq(stores.id, storeId))
      .returning({ id: stores.id, tenantId: stores.tenantId, status: stores.status });
    if (!store) throw new NotFoundError("Loja não encontrada.");
    await recordAudit(tx, {
      action: status === "approved" ? "store.approved" : "store.suspended",
      entityType: "store",
      entityId: store.id,
      tenantId: store.tenantId,
      storeId: store.id,
      actorUserId: ctx.userId,
      metadata: { status },
      meta,
    });
    return store;
  });
}

export async function getStoreSettings(ctx: AuthContext) {
  requirePermission(ctx, "store_settings:read");
  const { tenantId, store } = await getContextStore(ctx);
  const [settings] = await withRls(rlsFromContext(ctx), (tx) =>
    tx.select().from(storeSettings).where(and(eq(storeSettings.storeId, store.id), eq(storeSettings.tenantId, tenantId))),
  );
  return { store, settings };
}

export async function updateStoreSettings(ctx: AuthContext, input: StoreSettingsInput, meta: RequestMeta) {
  requirePermission(ctx, "store_settings:update");
  requirePermission(ctx, "stores:update");
  const { tenantId, store } = await getContextStore(ctx);
  const { storeName, storeSlug, latitude, longitude, ...settingsInput } = input;
  const normalizedSettings = {
    ...settingsInput,
    latitude: latitude ? latitude : null,
    longitude: longitude ? longitude : null,
  };
  try {
    return await withRls(rlsFromContext(ctx), async (tx) => {
      const [updatedStore] = await tx
        .update(stores)
        .set({ name: storeName, slug: storeSlug, updatedAt: new Date() })
        .where(and(eq(stores.id, store.id), eq(stores.tenantId, tenantId)))
        .returning({ id: stores.id });
      if (!updatedStore) throw new NotFoundError("Loja não encontrada.");
      const [settings] = await tx
        .insert(storeSettings)
        .values({ ...normalizedSettings, storeId: store.id, tenantId, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: storeSettings.storeId,
          set: { ...normalizedSettings, updatedAt: new Date() },
        })
        .returning({ id: storeSettings.id });
      if (!settings) throw new Error("Falha ao salvar as configurações da loja.");
      await recordAudit(tx, {
        action: "store.settings.updated",
        entityType: "store_settings",
        entityId: settings.id,
        tenantId,
        storeId: store.id,
        actorUserId: ctx.userId,
        metadata: { storeName, storeSlug },
        meta,
      });
      return settings;
    });
  } catch (error) {
    if (pgErrorCode(error) === "23505") throw new ConflictError("Já existe uma loja com esse identificador nesta conta.");
    throw error;
  }
}

export async function getStoreCategories(ctx: AuthContext) {
  requirePermission(ctx, "categories:read");
  const { tenantId, store } = await getContextStore(ctx);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const available = await tx.select({ id: categories.id, name: categories.name }).from(categories).where(eq(categories.isActive, true));
    const selected = await tx
      .select({ id: storeCategories.categoryId })
      .from(storeCategories)
      .where(and(eq(storeCategories.storeId, store.id), eq(storeCategories.tenantId, tenantId)));
    const selectedIds = new Set(selected.map((row) => row.id));
    return { store, categories: available.map((category) => ({ ...category, selected: selectedIds.has(category.id) })) };
  });
}

export async function updateStoreCategories(ctx: AuthContext, categoryIds: string[], meta: RequestMeta) {
  requirePermission(ctx, "categories:manage");
  const { tenantId, store } = await getContextStore(ctx);
  const uniqueIds = [...new Set(categoryIds)];
  return withRls(rlsFromContext(ctx), async (tx) => {
    const assigned = await tx
      .selectDistinct({ categoryId: products.categoryId })
      .from(products)
      .where(and(eq(products.storeId, store.id), eq(products.tenantId, tenantId)));
    if (assigned.some(({ categoryId }) => !uniqueIds.includes(categoryId))) {
      throw new ConflictError("Uma categoria usada por produtos não pode ser desabilitada.");
    }
    if (uniqueIds.length > 0) {
      const active = await tx.select({ id: categories.id }).from(categories).where(and(inArray(categories.id, uniqueIds), eq(categories.isActive, true)));
      if (active.length !== uniqueIds.length) throw new ConflictError("Uma das categorias selecionadas não está disponível.");
    }
    await tx.delete(storeCategories).where(and(eq(storeCategories.storeId, store.id), eq(storeCategories.tenantId, tenantId)));
    if (uniqueIds.length) {
      await tx.insert(storeCategories).values(uniqueIds.map((categoryId) => ({ storeId: store.id, tenantId, categoryId })));
    }
    await recordAudit(tx, {
      action: "store.categories.updated",
      entityType: "store",
      entityId: store.id,
      tenantId,
      storeId: store.id,
      actorUserId: ctx.userId,
      metadata: { categoryIds: uniqueIds },
      meta,
    });
    return { storeId: store.id };
  });
}
