import "server-only";
import { eq, inArray } from "drizzle-orm";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { withRls, type RlsContext } from "@/db";
import { permissions, rolePermissions, roles, tenants, userRoles } from "@/db/schema";
import type { Permission } from "@/lib/permissions/catalog";
import type { AuthContext } from "@/lib/permissions";
import { SESSION_COOKIE, validateSession } from "./session";

/** Monta o contexto de autorização a partir do banco. Nada vem do navegador além do token de sessão. */
export async function loadAuthContext(user: { id: string; email: string; name: string }): Promise<AuthContext | null> {
  const memberships = await withRls({ scope: "anonymous", userId: user.id }, (tx) =>
    tx
      .select({
        roleId: roles.id,
        roleKey: roles.key,
        roleScope: roles.scope,
        tenantId: userRoles.tenantId,
        storeId: userRoles.storeId,
      })
      .from(userRoles)
      .innerJoin(roles, eq(roles.id, userRoles.roleId))
      .where(eq(userRoles.userId, user.id)),
  );
  if (memberships.length === 0) return null;

  const platform = memberships.filter((m) => m.roleScope === "platform");
  let chosen = memberships;
  let scope: AuthContext["scope"];
  let tenantId: string | null = null;
  let storeId: string | null = null;

  if (platform.length > 0) {
    scope = "platform";
    chosen = platform;
  } else {
    const tenantRoles = memberships.filter((m) => m.tenantId);
    const first = tenantRoles[0];
    if (first?.tenantId) {
      // Fase 1: um usuário atua em um único tenant (o primeiro vínculo). Seletor de tenant fica para fase futura.
      scope = "tenant";
      tenantId = first.tenantId;
      chosen = tenantRoles.filter((m) => m.tenantId === tenantId);
      storeId = chosen.find((m) => m.storeId)?.storeId ?? null;
    } else {
      scope = "independent";
    }
  }

  if (scope === "tenant" && tenantId) {
    const [tenant] = await withRls({ scope: "tenant", tenantId, userId: user.id }, (tx) =>
      tx.select({ status: tenants.status }).from(tenants).where(eq(tenants.id, tenantId!)),
    );
    if (tenant?.status !== "active") return null; // conta suspensa/pendente não opera
  }

  const roleIds = chosen.map((m) => m.roleId);
  const permRows = await withRls({ scope: "anonymous", userId: user.id }, (tx) =>
    tx
      .select({ key: permissions.key })
      .from(rolePermissions)
      .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
      .where(inArray(rolePermissions.roleId, roleIds)),
  );

  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    scope,
    tenantId,
    storeId,
    roles: [...new Set(chosen.map((m) => m.roleKey))],
    permissions: new Set(permRows.map((p) => p.key as Permission)),
  };
}

/** Contexto da requisição atual (memoizado por requisição) ou null se não autenticado. */
export const getAuthContext = cache(async (): Promise<AuthContext | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await validateSession(token);
  if (!session) return null;
  return loadAuthContext(session.user);
});

export async function requireAuth(): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/login");
  return ctx;
}

/** Garante o escopo esperado; caso contrário envia o usuário para a área correta. */
export async function requireScope(scope: "platform" | "tenant"): Promise<AuthContext> {
  const ctx = await requireAuth();
  if (ctx.scope !== scope) redirect("/");
  return ctx;
}

export async function requireCourierContext(): Promise<AuthContext> {
  const ctx = await requireAuth();
  if (!ctx.roles.includes("courier_own") && !ctx.roles.includes("courier_third_party")) redirect("/");
  if (!ctx.tenantId) redirect("/");
  return ctx;
}

/** Traduz o contexto autenticado para o contexto de RLS da transação. */
export function rlsFromContext(ctx: AuthContext): RlsContext {
  if (ctx.scope === "platform") return { scope: "platform", userId: ctx.userId };
  if (ctx.scope === "tenant" && ctx.tenantId) return { scope: "tenant", tenantId: ctx.tenantId, userId: ctx.userId };
  return { scope: "anonymous", userId: ctx.userId };
}
