import "server-only";
import { and, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { categories, products, storePaymentSettings, storeSettings, stores, tenants } from "@/db/schema";

export async function listMarketplaceCategories() {
  return db
    .select({ id: categories.id, name: categories.name, slug: categories.slug })
    .from(categories)
    .where(eq(categories.isActive, true))
    .orderBy(categories.name);
}

export async function listMarketplaceStores(search = "", categoryId = "") {
  const filters = [eq(stores.status, "approved"), eq(tenants.status, "active")];
  const normalizedSearch = search.trim();
  if (normalizedSearch) {
    const pattern = `%${normalizedSearch.replace(/[%_]/g, "\\$&")}%`;
    filters.push(or(ilike(stores.name, pattern), ilike(storeSettings.description, pattern), ilike(storeSettings.city, pattern))!);
  }
  if (categoryId && /^[0-9a-f-]{36}$/i.test(categoryId)) {
    filters.push(sql`EXISTS (
      SELECT 1
      FROM store_categories sc
      INNER JOIN categories c ON c.id = sc.category_id
      WHERE sc.store_id = ${stores.id}
        AND sc.tenant_id = ${stores.tenantId}
        AND c.id = ${categoryId}
        AND c.is_active = true
    )`);
  }
  return db
    .select({
      tenantSlug: tenants.slug,
      storeSlug: stores.slug,
      storeName: stores.name,
      description: storeSettings.description,
      city: storeSettings.city,
      state: storeSettings.state,
      deliveryFee: storeSettings.deliveryFee,
      minimumOrderAmount: storeSettings.minimumOrderAmount,
      estimatedDeliveryMinutes: storeSettings.estimatedDeliveryMinutes,
      acceptingOrders: storeSettings.acceptingOrders,
      paymentProvider: storePaymentSettings.provider,
      pixKey: storePaymentSettings.pixKey,
      pixKeyType: storePaymentSettings.pixKeyType,
    })
    .from(stores)
    .innerJoin(tenants, eq(tenants.id, stores.tenantId))
    .innerJoin(
      storeSettings,
      and(eq(storeSettings.storeId, stores.id), eq(storeSettings.tenantId, stores.tenantId)),
    )
    .leftJoin(
      storePaymentSettings,
      and(eq(storePaymentSettings.storeId, stores.id), eq(storePaymentSettings.tenantId, stores.tenantId)),
    )
    .where(and(...filters))
    .orderBy(stores.name);
}

export async function getPublicStoreMenu(tenantSlug: string, storeSlug: string) {
  const [store] = await db
    .select({
      id: stores.id,
      tenantId: stores.tenantId,
      tenantSlug: tenants.slug,
      storeSlug: stores.slug,
      name: stores.name,
      status: stores.status,
      description: storeSettings.description,
      phone: storeSettings.phone,
      address: storeSettings.address,
      city: storeSettings.city,
      state: storeSettings.state,
      postalCode: storeSettings.postalCode,
      deliveryFee: storeSettings.deliveryFee,
      minimumOrderAmount: storeSettings.minimumOrderAmount,
      estimatedDeliveryMinutes: storeSettings.estimatedDeliveryMinutes,
      acceptingOrders: storeSettings.acceptingOrders,
      paymentProvider: storePaymentSettings.provider,
      pixKey: storePaymentSettings.pixKey,
      pixKeyType: storePaymentSettings.pixKeyType,
    })
    .from(stores)
    .innerJoin(tenants, eq(tenants.id, stores.tenantId))
    .innerJoin(
      storeSettings,
      and(eq(storeSettings.storeId, stores.id), eq(storeSettings.tenantId, stores.tenantId)),
    )
    .leftJoin(
      storePaymentSettings,
      and(eq(storePaymentSettings.storeId, stores.id), eq(storePaymentSettings.tenantId, stores.tenantId)),
    )
    .where(and(eq(tenants.slug, tenantSlug), eq(stores.slug, storeSlug), eq(stores.status, "approved"), eq(tenants.status, "active")))
    .limit(1);
  if (!store) return null;

  const menuProducts = await db
    .select({
      id: products.id,
      name: products.name,
      description: products.description,
      price: products.price,
      imageUrl: products.imageUrl,
      categoryId: categories.id,
      categoryName: categories.name,
    })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(and(eq(products.storeId, store.id), eq(products.tenantId, store.tenantId), eq(products.isAvailable, true), eq(categories.isActive, true)))
    .orderBy(categories.name, products.sortOrder, products.name);

  return { store, products: menuProducts };
}
