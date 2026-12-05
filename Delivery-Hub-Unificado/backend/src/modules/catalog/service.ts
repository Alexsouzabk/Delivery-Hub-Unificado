import "server-only";
import { and, eq } from "drizzle-orm";
import { withRls } from "@/db";
import { categories, products, storeCategories, stores } from "@/db/schema";
import { ConflictError, NotFoundError, pgErrorCode } from "@/lib/errors";
import { requirePermission, requireTenantId, type AuthContext } from "@/lib/permissions";
import { recordAudit, type RequestMeta } from "@/modules/audit/service";
import { rlsFromContext } from "@/modules/auth/context";
import type { ProductInput } from "./schemas";

async function getCurrentStore(ctx: AuthContext) {
  const tenantId = requireTenantId(ctx);
  const [store] = await withRls(rlsFromContext(ctx), (tx) =>
    tx
      .select({ id: stores.id, name: stores.name })
      .from(stores)
      .where(ctx.storeId ? and(eq(stores.id, ctx.storeId), eq(stores.tenantId, tenantId)) : eq(stores.tenantId, tenantId))
      .limit(1),
  );
  if (!store) throw new NotFoundError("Loja não encontrada.");
  return { tenantId, store };
}

export async function listProducts(ctx: AuthContext) {
  requirePermission(ctx, "products:read");
  const { tenantId, store } = await getCurrentStore(ctx);
  const rows = await withRls(rlsFromContext(ctx), (tx) =>
    tx
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        description: products.description,
        price: products.price,
        preparationTimeMinutes: products.preparationTimeMinutes,
        imageUrl: products.imageUrl,
        isAvailable: products.isAvailable,
        categoryId: categories.id,
        categoryName: categories.name,
      })
      .from(products)
      .innerJoin(categories, eq(categories.id, products.categoryId))
      .where(and(eq(products.storeId, store.id), eq(products.tenantId, tenantId)))
      .orderBy(products.sortOrder, products.name),
  );
  return { store, products: rows };
}

export async function saveProduct(ctx: AuthContext, input: ProductInput, meta: RequestMeta) {
  requirePermission(ctx, "products:manage");
  const { tenantId, store } = await getCurrentStore(ctx);
  try {
    return await withRls(rlsFromContext(ctx), async (tx) => {
      const [association] = await tx
        .select({ categoryId: storeCategories.categoryId })
        .from(storeCategories)
        .innerJoin(categories, eq(categories.id, storeCategories.categoryId))
        .where(
          and(
            eq(storeCategories.storeId, store.id),
            eq(storeCategories.tenantId, tenantId),
            eq(storeCategories.categoryId, input.categoryId),
            eq(categories.isActive, true),
          ),
        )
        .limit(1);
      if (!association) throw new ConflictError("Habilite essa categoria nas configurações antes de usá-la.");

      const values = {
        tenantId,
        storeId: store.id,
        categoryId: input.categoryId,
        name: input.name,
        slug: input.slug,
        description: input.description,
        price: input.price,
        preparationTimeMinutes: input.preparationTimeMinutes,
        imageUrl: input.imageUrl,
        isAvailable: input.isAvailable,
        updatedAt: new Date(),
      };
      const [product] = input.id
        ? await tx
            .update(products)
            .set(values)
            .where(and(eq(products.id, input.id), eq(products.tenantId, tenantId), eq(products.storeId, store.id)))
            .returning({ id: products.id })
        : await tx.insert(products).values(values).returning({ id: products.id });
      if (!product) throw new NotFoundError("Produto não encontrado.");
      await recordAudit(tx, {
        action: input.id ? "product.updated" : "product.created",
        entityType: "product",
        entityId: product.id,
        tenantId,
        storeId: store.id,
        actorUserId: ctx.userId,
        metadata: { categoryId: input.categoryId, isAvailable: input.isAvailable },
        meta,
      });
      return product;
    });
  } catch (error) {
    if (pgErrorCode(error) === "23505") throw new ConflictError("Já existe um produto com esse identificador nesta loja.");
    throw error;
  }
}

export async function deleteProduct(ctx: AuthContext, productId: string, meta: RequestMeta) {
  requirePermission(ctx, "products:manage");
  const { tenantId, store } = await getCurrentStore(ctx);
  try {
    return await withRls(rlsFromContext(ctx), async (tx) => {
      const [product] = await tx
        .delete(products)
        .where(and(eq(products.id, productId), eq(products.storeId, store.id), eq(products.tenantId, tenantId)))
        .returning({ id: products.id });
      if (!product) throw new NotFoundError("Produto não encontrado.");
      await recordAudit(tx, {
        action: "product.deleted",
        entityType: "product",
        entityId: product.id,
        tenantId,
        storeId: store.id,
        actorUserId: ctx.userId,
        meta,
      });
    });
  } catch (error) {
    if (pgErrorCode(error) === "23503") {
      throw new ConflictError("Este produto já aparece em pedidos e não pode ser excluído. Marque-o como indisponível no cardápio.");
    }
    throw error;
  }
}
