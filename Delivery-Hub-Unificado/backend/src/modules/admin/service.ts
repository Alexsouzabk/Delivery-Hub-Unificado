import "server-only";
import { randomBytes } from "node:crypto";
import { and, count, eq, gte, inArray, sql, sum } from "drizzle-orm";
import { withRls } from "@/db";
import { couriers, orders, platformSettings, roles, storeSettings, stores, tenants, userRoles, users } from "@/db/schema";
import { ConflictError, NotFoundError, pgErrorCode } from "@/lib/errors";
import { requirePermission, requirePlatform, type AuthContext } from "@/lib/permissions";
import { hashPassword } from "@/lib/security/password";
import { recordAudit, type RequestMeta } from "@/modules/audit/service";
import { rlsFromContext } from "@/modules/auth/context";
import { comissaoEfetiva, proximaSegunda, slugDe, statusLojaAdmin, valorComissao, valorRepasse } from "./rules";
import type { ConfigComissoes, NovaLoja } from "./schemas";

type Tx = Parameters<Parameters<typeof withRls>[1]>[0];
const num = (v: string | number | null | undefined) => (v == null ? 0 : Number(v));

function inicioDoMes(hoje = new Date()) {
  return new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), 1));
}
function inicioDaSemana(hoje = new Date()) {
  const d = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d;
}

async function lerConfig(tx: Tx) {
  const [s] = await tx.select().from(platformSettings).limit(1);
  return s ?? null;
}

async function comissaoPadrao(tx: Tx) {
  return num((await lerConfig(tx))?.defaultCommissionPercent ?? "12");
}

/** Subtotal de pedidos entregues por loja desde `desde`. */
async function vendasPorLoja(tx: Tx, desde: Date) {
  const rows = await tx
    .select({ storeId: orders.storeId, subtotal: sum(orders.subtotal), total: sum(orders.total) })
    .from(orders)
    .where(and(eq(orders.status, "delivered"), gte(orders.createdAt, desde)))
    .groupBy(orders.storeId);
  return new Map(rows.map((r) => [r.storeId, { subtotal: num(r.subtotal), total: num(r.total) }]));
}

async function linhasLojas(tx: Tx, filtroStoreId?: string) {
  const padrao = await comissaoPadrao(tx);
  const vendas = await vendasPorLoja(tx, inicioDoMes());
  const rows = await tx
    .select({
      id: stores.id, nome: stores.name, storeStatus: stores.status, tenantStatus: tenants.status,
      cnpj: tenants.cnpj, comissao: tenants.commissionPercent, cidade: storeSettings.city,
    })
    .from(stores)
    .innerJoin(tenants, eq(tenants.id, stores.tenantId))
    .leftJoin(storeSettings, eq(storeSettings.storeId, stores.id))
    .where(filtroStoreId ? eq(stores.id, filtroStoreId) : undefined)
    .orderBy(stores.name);
  return rows.map((r) => ({
    id: r.id,
    nome: r.nome,
    cnpj: r.cnpj ?? "",
    cidade: r.cidade ?? "",
    status: statusLojaAdmin(r.storeStatus, r.tenantStatus),
    vendasMes: vendas.get(r.id)?.total ?? 0,
    comissaoPercentual: comissaoEfetiva(r.comissao == null ? null : num(r.comissao), padrao),
  }));
}

async function umaLoja(tx: Tx, storeId: string) {
  const [l] = await linhasLojas(tx, storeId);
  if (!l) throw new NotFoundError("Loja não encontrada.");
  return l;
}

export async function listarLojas(ctx: AuthContext) {
  requirePlatform(ctx);
  requirePermission(ctx, "tenants:read");
  return withRls(rlsFromContext(ctx), (tx) => linhasLojas(tx));
}

/**
 * Cria conta, loja e proprietário. A senha inicial é aleatória e não é exibida:
 * o proprietário define a própria senha pela recuperação de senha.
 */
export async function criarLoja(ctx: AuthContext, input: NovaLoja, meta: RequestMeta) {
  requirePlatform(ctx);
  requirePermission(ctx, "tenants:create");
  const passwordHash = await hashPassword(randomBytes(32).toString("base64url"));
  const sufixo = randomBytes(3).toString("hex");
  try {
    return await withRls(rlsFromContext(ctx), async (tx) => {
      const [tenant] = await tx.insert(tenants).values({
        name: input.nome, slug: slugDe(input.nome, sufixo), status: "active",
        cnpj: input.cnpj, commissionPercent: input.comissaoPercentual.toFixed(2),
      }).returning({ id: tenants.id });
      if (!tenant) throw new Error("Falha ao criar conta");
      const [store] = await tx.insert(stores).values({
        tenantId: tenant.id, name: input.nome, slug: slugDe(input.nome, sufixo), status: "pending",
      }).returning({ id: stores.id });
      if (!store) throw new Error("Falha ao criar loja");
      await tx.insert(storeSettings).values({ tenantId: tenant.id, storeId: store.id, city: input.cidade, phone: input.telefone });
      const [owner] = await tx.insert(users).values({ email: input.email, name: input.nome, passwordHash }).returning({ id: users.id });
      if (!owner) throw new Error("Falha ao criar usuário");
      const [ownerRole] = await tx.select({ id: roles.id }).from(roles).where(eq(roles.key, "store_owner"));
      if (!ownerRole) throw new Error("Papel store_owner ausente. Execute o seed.");
      await tx.insert(userRoles).values({ userId: owner.id, roleId: ownerRole.id, tenantId: tenant.id, storeId: store.id });
      await recordAudit(tx, {
        action: "admin.store.created", entityType: "store", entityId: store.id, tenantId: tenant.id, storeId: store.id,
        actorUserId: ctx.userId, metadata: { cnpj: input.cnpj, comissaoPercentual: input.comissaoPercentual }, meta,
      });
      return umaLoja(tx, store.id);
    });
  } catch (err) {
    if (pgErrorCode(err) === "23505") throw new ConflictError("Já existe uma loja com esse CNPJ ou um usuário com esse e-mail.");
    throw err;
  }
}

export async function alterarStatusLoja(ctx: AuthContext, storeId: string, status: "ativo" | "suspenso", meta: RequestMeta) {
  requirePlatform(ctx);
  requirePermission(ctx, "stores:approve");
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [store] = await tx.update(stores)
      .set({ status: status === "ativo" ? "approved" : "suspended", updatedAt: new Date() })
      .where(eq(stores.id, storeId))
      .returning({ id: stores.id, tenantId: stores.tenantId });
    if (!store) throw new NotFoundError("Loja não encontrada.");
    // Reativar também reativa a conta, senão a loja continuaria fora do ar.
    if (status === "ativo") await tx.update(tenants).set({ status: "active", updatedAt: new Date() }).where(eq(tenants.id, store.tenantId));
    await recordAudit(tx, {
      action: status === "ativo" ? "store.approved" : "store.suspended", entityType: "store", entityId: store.id,
      tenantId: store.tenantId, storeId: store.id, actorUserId: ctx.userId, metadata: { status }, meta,
    });
    return umaLoja(tx, store.id);
  });
}

export async function atualizarComissaoLoja(ctx: AuthContext, storeId: string, percentual: number, meta: RequestMeta) {
  requirePlatform(ctx);
  requirePermission(ctx, "subscriptions:manage");
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [store] = await tx.select({ tenantId: stores.tenantId }).from(stores).where(eq(stores.id, storeId));
    if (!store) throw new NotFoundError("Loja não encontrada.");
    await tx.update(tenants).set({ commissionPercent: percentual.toFixed(2), updatedAt: new Date() }).where(eq(tenants.id, store.tenantId));
    await recordAudit(tx, {
      action: "admin.store.commission_updated", entityType: "tenant", entityId: store.tenantId, tenantId: store.tenantId,
      storeId, actorUserId: ctx.userId, metadata: { comissaoPercentual: percentual }, meta,
    });
    return umaLoja(tx, storeId);
  });
}

function paraConfig(s: Awaited<ReturnType<typeof lerConfig>>): ConfigComissoes {
  return {
    comissaoPadrao: num(s?.defaultCommissionPercent ?? "12"),
    taxaTransacaoCartao: num(s?.cardFeePercent ?? "0"),
    remuneracaoEntregadorKm: { seco: num(s?.normalCourierPerKm ?? "3"), chuva: num(s?.rainyCourierPerKm ?? "6") },
  };
}

export async function obterComissoes(ctx: AuthContext) {
  requirePlatform(ctx);
  requirePermission(ctx, "subscriptions:manage");
  return withRls(rlsFromContext(ctx), async (tx) => paraConfig(await lerConfig(tx)));
}

export async function salvarComissoes(ctx: AuthContext, input: ConfigComissoes, meta: RequestMeta) {
  requirePlatform(ctx);
  requirePermission(ctx, "subscriptions:manage");
  return withRls(rlsFromContext(ctx), async (tx) => {
    const valores = {
      defaultCommissionPercent: input.comissaoPadrao.toFixed(2),
      cardFeePercent: input.taxaTransacaoCartao.toFixed(2),
      normalCourierPerKm: input.remuneracaoEntregadorKm.seco.toFixed(2),
      rainyCourierPerKm: input.remuneracaoEntregadorKm.chuva.toFixed(2),
    };
    const existente = await lerConfig(tx);
    const [salvo] = existente
      ? await tx.update(platformSettings).set({ ...valores, updatedAt: new Date() }).where(eq(platformSettings.id, existente.id)).returning()
      : await tx.insert(platformSettings).values(valores).returning();
    if (!salvo) throw new Error("Falha ao salvar as comissões.");
    await recordAudit(tx, {
      action: "platform.commissions.updated", entityType: "platform_settings", entityId: salvo.id,
      actorUserId: ctx.userId, metadata: valores, meta,
    });
    return paraConfig(salvo);
  });
}

/** Repasses estimados da semana: pedidos entregues desde segunda, menos a comissão de cada loja. */
async function calcularRepasses(tx: Tx) {
  const padrao = await comissaoPadrao(tx);
  const vendas = await vendasPorLoja(tx, inicioDaSemana());
  const ids = [...vendas.keys()];
  if (ids.length === 0) return [];
  const lojas = await tx
    .select({ id: stores.id, nome: stores.name, comissao: tenants.commissionPercent })
    .from(stores).innerJoin(tenants, eq(tenants.id, stores.tenantId))
    .where(inArray(stores.id, ids));
  return lojas.map((l) => {
    const pct = comissaoEfetiva(l.comissao == null ? null : num(l.comissao), padrao);
    const subtotal = vendas.get(l.id)?.subtotal ?? 0;
    return { lojaId: l.id, nome: l.nome, subtotal, comissao: valorComissao(subtotal, pct), repasse: valorRepasse(subtotal, pct) };
  });
}

export async function repasses(ctx: AuthContext) {
  requirePlatform(ctx);
  requirePermission(ctx, "subscriptions:manage");
  return withRls(rlsFromContext(ctx), async (tx) => {
    const previsto = proximaSegunda(new Date());
    const itens = (await calcularRepasses(tx))
      .filter((r) => r.repasse > 0)
      .sort((a, b) => b.repasse - a.repasse)
      .map((r) => ({ id: r.lojaId, lojaNome: r.nome, valor: r.repasse, previstoPara: previsto, status: "pendente" as const }));
    const totalPendente = Math.round(itens.reduce((t, i) => t + i.valor * 100, 0)) / 100;
    return { proximaRodada: itens.length ? previsto : null, totalPendente, itens };
  });
}

export async function metricas(ctx: AuthContext) {
  requirePlatform(ctx);
  requirePermission(ctx, "dashboard:view");
  return withRls(rlsFromContext(ctx), async (tx) => {
    const padrao = await comissaoPadrao(tx);
    const vendas = await vendasPorLoja(tx, inicioDoMes());
    const lojasRows = await tx
      .select({ id: stores.id, nome: stores.name, storeStatus: stores.status, tenantStatus: tenants.status, comissao: tenants.commissionPercent })
      .from(stores).innerJoin(tenants, eq(tenants.id, stores.tenantId));
    let gmv = 0; let comissaoTotal = 0;
    const top: { lojaId: string; nome: string; repasse: number }[] = [];
    for (const l of lojasRows) {
      const v = vendas.get(l.id);
      if (!v) continue;
      const pct = comissaoEfetiva(l.comissao == null ? null : num(l.comissao), padrao);
      gmv += v.total;
      comissaoTotal += valorComissao(v.subtotal, pct);
      top.push({ lojaId: l.id, nome: l.nome, repasse: valorRepasse(v.subtotal, pct) });
    }
    const [online] = await tx.select({ n: count() }).from(couriers).where(and(eq(couriers.isOnline, true), eq(couriers.status, "active")));

    const seteDias = new Date(); seteDias.setUTCHours(0, 0, 0, 0); seteDias.setUTCDate(seteDias.getUTCDate() - 6);
    const dia = sql<string>`to_char(${orders.createdAt} AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD')`;
    const porDia = await tx.select({ dia, n: count() }).from(orders).where(gte(orders.createdAt, seteDias)).groupBy(dia);
    const mapa = new Map(porDia.map((r) => [r.dia, r.n]));
    const pedidosPorDia = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(seteDias); d.setUTCDate(d.getUTCDate() + i);
      const chave = d.toISOString().slice(0, 10);
      return { dia: chave, pedidos: mapa.get(chave) ?? 0 };
    });

    return {
      gmv: Math.round(gmv * 100) / 100,
      comissaoLiquida: Math.round(comissaoTotal * 100) / 100,
      lojasAtivas: lojasRows.filter((l) => statusLojaAdmin(l.storeStatus, l.tenantStatus) === "ativo").length,
      entregadoresOnline: online?.n ?? 0,
      pedidosPorDia,
      topLojas: top.sort((a, b) => b.repasse - a.repasse).slice(0, 5),
    };
  });
}
