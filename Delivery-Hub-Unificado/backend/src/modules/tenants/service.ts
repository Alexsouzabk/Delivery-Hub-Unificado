import "server-only";
import { count, desc, eq } from "drizzle-orm";
import { withRls } from "@/db";
import { roles, storeSettings, stores, tenants, userRoles, users } from "@/db/schema";
import { ConflictError, pgErrorCode } from "@/lib/errors";
import { requirePermission, requirePlatform, requireTenantId, type AuthContext } from "@/lib/permissions";
import { hashPassword } from "@/lib/security/password";
import { recordAudit, type RequestMeta } from "@/modules/audit/service";
import { rlsFromContext } from "@/modules/auth/context";
import type { CreateTenantInput } from "./schemas";

/**
 * Cria conta (tenant), loja e usuário proprietário numa única transação, com auditoria.
 * A conta fica ativa para que o proprietário configure o catálogo, mas a loja
 * permanece fora do marketplace até aprovação da plataforma.
 */
export async function createTenantWithStore(ctx: AuthContext, input: CreateTenantInput, meta: RequestMeta) {
  requirePlatform(ctx);
  requirePermission(ctx, "tenants:create");
  const passwordHash = await hashPassword(input.ownerPassword); // fora da transação (custo alto)

  try {
    return await withRls(rlsFromContext(ctx), async (tx) => {
      const [tenant] = await tx
        .insert(tenants)
        .values({ name: input.tenantName, slug: input.tenantSlug, status: "active" })
        .returning({ id: tenants.id });
      if (!tenant) throw new Error("Falha ao criar tenant");

      const [store] = await tx
        .insert(stores)
        .values({ tenantId: tenant.id, name: input.storeName, slug: input.storeSlug, status: "pending" })
        .returning({ id: stores.id });
      if (!store) throw new Error("Falha ao criar loja");
      await tx.insert(storeSettings).values({ tenantId: tenant.id, storeId: store.id });

      const [owner] = await tx
        .insert(users)
        .values({ email: input.ownerEmail, name: input.ownerName, passwordHash })
        .returning({ id: users.id });
      if (!owner) throw new Error("Falha ao criar usuário");

      const [ownerRole] = await tx.select({ id: roles.id }).from(roles).where(eq(roles.key, "store_owner"));
      if (!ownerRole) throw new Error("Papel store_owner ausente. Execute o seed.");
      await tx.insert(userRoles).values({ userId: owner.id, roleId: ownerRole.id, tenantId: tenant.id, storeId: store.id });

      const base = { actorUserId: ctx.userId, tenantId: tenant.id, meta };
      await recordAudit(tx, { ...base, action: "tenant.created", entityType: "tenant", entityId: tenant.id, metadata: { slug: input.tenantSlug } });
      await recordAudit(tx, { ...base, action: "store.created", entityType: "store", entityId: store.id, storeId: store.id, metadata: { slug: input.storeSlug } });
      await recordAudit(tx, { ...base, action: "user.created", entityType: "user", entityId: owner.id, metadata: { role: "store_owner" } });

      return { tenantId: tenant.id, storeId: store.id, ownerId: owner.id };
    });
  } catch (err) {
    if (pgErrorCode(err) === "23505") {
      throw new ConflictError("Já existe uma conta, loja ou usuário com esses dados (identificador ou e-mail).");
    }
    throw err;
  }
}

export async function listTenantsWithStores(ctx: AuthContext) {
  requirePlatform(ctx);
  requirePermission(ctx, "tenants:read");
  return withRls(rlsFromContext(ctx), (tx) =>
    tx
      .select({
        tenantId: tenants.id,
        tenantName: tenants.name,
        tenantStatus: tenants.status,
        storeId: stores.id,
        storeName: stores.name,
        storeStatus: stores.status,
        createdAt: tenants.createdAt,
      })
      .from(tenants)
      .leftJoin(stores, eq(stores.tenantId, tenants.id))
      .orderBy(desc(tenants.createdAt)),
  );
}

export async function getPlatformOverview(ctx: AuthContext) {
  requirePlatform(ctx);
  requirePermission(ctx, "dashboard:view");
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [tenantCount] = await tx.select({ n: count() }).from(tenants);
    const storeStatusRows = await tx.select({ status: stores.status, n: count() }).from(stores).groupBy(stores.status);
    return {
      tenants: tenantCount?.n ?? 0,
      storesByStatus: Object.fromEntries(storeStatusRows.map((r) => [r.status, r.n])) as Record<string, number>,
    };
  });
}

export async function getStoreOverview(ctx: AuthContext) {
  const tenantId = requireTenantId(ctx);
  requirePermission(ctx, "dashboard:view");
  return withRls(rlsFromContext(ctx), async (tx) => {
    const storeRows = await tx
      .select({ id: stores.id, name: stores.name, status: stores.status })
      .from(stores)
      .where(eq(stores.tenantId, tenantId));
    const [members] = await tx.select({ n: count() }).from(userRoles).where(eq(userRoles.tenantId, tenantId));
    return { stores: storeRows, members: members?.n ?? 0 };
  });
}
