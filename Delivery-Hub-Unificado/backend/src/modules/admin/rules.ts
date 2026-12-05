/** Regras puras do painel admin (sem banco), testadas em tests/admin-rules.test.ts. */

export type StatusLojaAdmin = "ativo" | "suspenso" | "pendente";

/** Loja só está "ativo" quando a loja foi aprovada e a conta (tenant) está ativa. */
export function statusLojaAdmin(storeStatus: string, tenantStatus: string): StatusLojaAdmin {
  if (storeStatus === "suspended" || tenantStatus === "suspended") return "suspenso";
  if (storeStatus === "approved" && tenantStatus === "active") return "ativo";
  return "pendente";
}

/** Comissão própria da loja; sem ela, vale a comissão padrão da plataforma. */
export function comissaoEfetiva(propria: number | null, padrao: number): number {
  return propria ?? padrao;
}

const centavos = (v: number) => Math.round(v * 100);

/** Comissão da plataforma sobre o subtotal dos produtos (não incide na taxa de entrega). */
export function valorComissao(subtotal: number, percentual: number): number {
  return centavos(subtotal * percentual / 100) / 100;
}

/** Repasse à loja = subtotal − comissão. A taxa de entrega não entra no repasse da loja. */
export function valorRepasse(subtotal: number, percentual: number): number {
  return (centavos(subtotal) - centavos(valorComissao(subtotal, percentual))) / 100;
}

/** Próxima rodada de repasses: a próxima segunda-feira (data em AAAA-MM-DD, UTC). */
export function proximaSegunda(hoje: Date): string {
  const d = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate()));
  const faltam = ((8 - d.getUTCDay()) % 7) || 7;
  d.setUTCDate(d.getUTCDate() + faltam);
  return d.toISOString().slice(0, 10);
}

/** Identificador de URL a partir do nome, com sufixo aleatório para evitar colisão. */
export function slugDe(nome: string, sufixo: string): string {
  const base = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "loja";
  return `${base}-${sufixo}`;
}
