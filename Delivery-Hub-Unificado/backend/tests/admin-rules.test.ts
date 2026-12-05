import { describe, expect, it } from "vitest";
import { comissaoEfetiva, proximaSegunda, slugDe, statusLojaAdmin, valorComissao, valorRepasse } from "@/modules/admin/rules";
import { configComissoesSchema, novaLojaSchema } from "@/modules/admin/schemas";

describe("regras do painel admin", () => {
  it("loja só fica ativa com loja aprovada e conta ativa", () => {
    expect(statusLojaAdmin("approved", "active")).toBe("ativo");
    expect(statusLojaAdmin("approved", "suspended")).toBe("suspenso");
    expect(statusLojaAdmin("suspended", "active")).toBe("suspenso");
    expect(statusLojaAdmin("pending", "active")).toBe("pendente");
  });

  it("comissão própria da loja vence a padrão, inclusive zero", () => {
    expect(comissaoEfetiva(null, 12)).toBe(12);
    expect(comissaoEfetiva(8, 12)).toBe(8);
    expect(comissaoEfetiva(0, 12)).toBe(0);
  });

  it("repasse = subtotal menos comissão, arredondado em centavos", () => {
    expect(valorComissao(100, 12)).toBe(12);
    expect(valorRepasse(100, 12)).toBe(88);
    expect(valorComissao(33.33, 12)).toBe(4);
    expect(valorRepasse(33.33, 12)).toBe(29.33);
  });

  it("próxima rodada é a próxima segunda-feira", () => {
    expect(proximaSegunda(new Date("2026-12-04T12:00:00Z"))).toBe("2026-12-07"); // sexta
    expect(proximaSegunda(new Date("2026-12-07T12:00:00Z"))).toBe("2026-12-14"); // segunda
  });

  it("slug sem acentos e com sufixo", () => {
    expect(slugDe("Pão & Café São João", "a1b2c3")).toBe("pao-cafe-sao-joao-a1b2c3");
  });

  it("recusa comissão fora de 0 a 100 e chuva menor que tarifa normal", () => {
    const base = { nome: "Loja", cnpj: "12345678000190", email: "a@b.com", telefone: "11999999999", cidade: "SP" };
    expect(novaLojaSchema.safeParse({ ...base, comissaoPercentual: 101 }).success).toBe(false);
    expect(novaLojaSchema.safeParse({ ...base, comissaoPercentual: 12 }).success).toBe(true);
    expect(configComissoesSchema.safeParse({ comissaoPadrao: 12, taxaTransacaoCartao: 2, remuneracaoEntregadorKm: { seco: 3, chuva: 2 } }).success).toBe(false);
  });
});
