import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/security/password";
import { generateToken, hashToken } from "@/lib/security/tokens";
import { loginSchema } from "@/modules/auth/schemas";
import { createTenantSchema } from "@/modules/tenants/schemas";

describe("senhas e tokens", () => {
  it("usa argon2id e valida corretamente", async () => {
    const h = await hashPassword("uma-senha-bem-longa");
    expect(h.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(h, "uma-senha-bem-longa")).toBe(true);
    expect(await verifyPassword(h, "outra")).toBe(false);
    expect(await verifyPassword(null, "qualquer")).toBe(false);
    expect(await verifyPassword("lixo-invalido", "x")).toBe(false);
  });
  it("tokens são aleatórios e só o hash é determinístico", () => {
    const a = generateToken(), b = generateToken();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(43);
    expect(hashToken(a)).toBe(hashToken(a));
    expect(hashToken(a)).not.toContain(a);
  });
});

describe("validação Zod", () => {
  it("login normaliza e-mail", () => {
    const r = loginSchema.parse({ email: "  USER@Exemplo.COM ", password: "x" });
    expect(r.email).toBe("user@exemplo.com");
    expect(loginSchema.safeParse({ email: "nao-email", password: "x" }).success).toBe(false);
  });
  it("criação de tenant exige slug válido e senha forte", () => {
    const base = { tenantName: "Rede", tenantSlug: "rede-a", storeName: "Loja", storeSlug: "loja-1", ownerName: "Ana", ownerEmail: "ana@x.com", ownerPassword: "123456789012" };
    expect(createTenantSchema.safeParse(base).success).toBe(true);
    expect(createTenantSchema.safeParse({ ...base, tenantSlug: "Rede A!" }).success).toBe(false);
    expect(createTenantSchema.safeParse({ ...base, ownerPassword: "curta" }).success).toBe(false);
  });
});
