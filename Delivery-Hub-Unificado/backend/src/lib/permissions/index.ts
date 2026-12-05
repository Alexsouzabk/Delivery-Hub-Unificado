import { ForbiddenError } from "@/lib/errors";
import type { Permission } from "./catalog";

export type AuthScope = "platform" | "tenant" | "independent";

export interface AuthContext {
  userId: string;
  email: string;
  name: string;
  scope: AuthScope;
  tenantId: string | null;
  storeId: string | null;
  roles: string[];
  permissions: ReadonlySet<Permission>;
}

export function can(ctx: AuthContext, permission: Permission): boolean {
  return ctx.permissions.has(permission);
}

export function requirePermission(ctx: AuthContext, permission: Permission): void {
  if (!can(ctx, permission)) throw new ForbiddenError();
}

export function requirePlatform(ctx: AuthContext): void {
  if (ctx.scope !== "platform") throw new ForbiddenError();
}

/** Retorna o tenant do contexto ou nega acesso. Nunca aceita tenant vindo do cliente. */
export function requireTenantId(ctx: AuthContext): string {
  if (ctx.scope !== "tenant" || !ctx.tenantId) throw new ForbiddenError();
  return ctx.tenantId;
}
