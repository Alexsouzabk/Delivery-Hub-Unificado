import { describe, expect, it } from "vitest";
import { ForbiddenError } from "@/lib/errors";
import { ALL_PERMISSIONS, SYSTEM_ROLES, type Permission } from "@/lib/permissions/catalog";
import { can, requirePermission, requirePlatform, requireTenantId, type AuthContext } from "@/lib/permissions";

const ctx = (over: Partial<AuthContext> & { perms?: Permission[] } = {}): AuthContext => ({
  userId: "u1", email: "a@b.com", name: "A", scope: "tenant", tenantId: "t1", storeId: null, roles: [],
  permissions: new Set(over.perms ?? []), ...over,
});

describe("permissões", () => {
  it("can/require respeitam o conjunto de permissões", () => {
    const c = ctx({ perms: ["dashboard:view"] });
    expect(can(c, "dashboard:view")).toBe(true);
    expect(can(c, "tenants:create")).toBe(false);
    expect(() => requirePermission(c, "tenants:create")).toThrow(ForbiddenError);
  });
  it("requirePlatform nega usuário de tenant", () => {
    expect(() => requirePlatform(ctx())).toThrow(ForbiddenError);
    expect(() => requirePlatform(ctx({ scope: "platform", tenantId: null }))).not.toThrow();
  });
  it("requireTenantId nega plataforma e contexto sem tenant", () => {
    expect(requireTenantId(ctx())).toBe("t1");
    expect(() => requireTenantId(ctx({ scope: "platform", tenantId: null }))).toThrow(ForbiddenError);
    expect(() => requireTenantId(ctx({ tenantId: null }))).toThrow(ForbiddenError);
  });
  it("catálogo: 12 papéis, chaves únicas e só permissões existentes", () => {
    expect(SYSTEM_ROLES).toHaveLength(12);
    expect(new Set(SYSTEM_ROLES.map((r) => r.key)).size).toBe(12);
    for (const r of SYSTEM_ROLES) for (const p of r.permissions) expect(ALL_PERMISSIONS).toContain(p);
  });
  it("papéis de loja nunca recebem permissões de plataforma", () => {
    for (const r of SYSTEM_ROLES.filter((r) => r.scope !== "platform")) {
      expect(r.permissions).not.toContain("tenants:create");
      expect(r.permissions).not.toContain("tenants:read");
    }
  });
});
