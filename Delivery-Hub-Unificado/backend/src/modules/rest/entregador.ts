import "server-only";
import { and, desc, eq, gte, inArray, notInArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, withRls } from "@/db";
import { courierDocuments, couriers, deliveryJobs, orderItems, orders, posSales, storeSettings, stores, supportTickets, tenants, users } from "@/db/schema";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { NaoConfigurado } from "@/lib/http";
import { requireTenantId, type AuthContext } from "@/lib/permissions";
import type { RequestMeta } from "@/modules/audit/service";
import { rlsFromContext } from "@/modules/auth/context";
import { performCourierJobAction, setCourierAvailability } from "@/modules/couriers/service";
import { enderecoTexto, numero, type EnderecoSnapshot } from "./mapeamento";

type StatusJob = (typeof deliveryJobs.status.enumValues)[number];

const statusEntrega: Record<StatusJob, string> = {
  offered: "disponivel", accepted: "aceita", picked_up: "coletando", in_transit: "entregando",
  delivered: "concluida", declined: "cancelada", cancelled: "cancelada",
} as Record<StatusJob, string>;

async function meuCadastro(ctx: AuthContext) {
  const tenantId = requireTenantId(ctx);
  const [c] = await withRls(rlsFromContext(ctx), (tx) =>
    tx.select({ courier: couriers, nome: users.name, email: users.email, userStatus: users.status })
      .from(couriers).innerJoin(users, eq(users.id, couriers.userId))
      .where(and(eq(couriers.userId, ctx.userId), eq(couriers.tenantId, tenantId))).limit(1),
  );
  if (!c) throw new NotFoundError("Cadastro de entregador não encontrado. Peça à loja para verificar seu acesso.");
  return c;
}

async function carregarEntregas(ctx: AuthContext, courierId: string, filtro: StatusJob[] | "historico", id?: string) {
  return withRls(rlsFromContext(ctx), async (tx) => {
    const condicoes = [eq(deliveryJobs.courierId, courierId)];
    if (id) condicoes.push(eq(deliveryJobs.id, id));
    if (filtro === "historico") condicoes.push(inArray(deliveryJobs.status, ["delivered", "cancelled", "declined"]));
    else condicoes.push(inArray(deliveryJobs.status, filtro));
    const linhas = await tx.select({
      job: deliveryJobs,
      loja: stores.name,
      lojaEndereco: storeSettings.address,
      lojaCidade: storeSettings.city,
      pedidoNumero: orders.publicNumber, pedidoCliente: orders.customerName, pedidoEndereco: orders.deliveryAddress,
      pedidoPrevisao: orders.estimatedDeliveryMinutes,
      vendaNumero: posSales.publicNumber, vendaCliente: posSales.customerName, vendaEndereco: posSales.deliveryAddress,
    }).from(deliveryJobs)
      .innerJoin(stores, eq(stores.id, deliveryJobs.storeId))
      .leftJoin(storeSettings, eq(storeSettings.storeId, deliveryJobs.storeId))
      .leftJoin(orders, eq(orders.id, deliveryJobs.orderId))
      .leftJoin(posSales, eq(posSales.id, deliveryJobs.posSaleId))
      .where(and(...condicoes))
      .orderBy(desc(deliveryJobs.createdAt))
      .limit(100);
    const pedidoIds = linhas.map((l) => l.job.orderId).filter((v): v is string => !!v);
    const itens = pedidoIds.length
      ? await tx.select({ orderId: orderItems.orderId, nome: orderItems.productName, quantidade: orderItems.quantity })
          .from(orderItems).where(inArray(orderItems.orderId, pedidoIds))
      : [];
    return linhas.map((l) => ({
      id: l.job.id,
      codigo: l.pedidoNumero ?? l.vendaNumero ?? "",
      restaurante: l.loja,
      endRestaurante: [l.lojaEndereco, l.lojaCidade].filter(Boolean).join(" - "),
      cliente: (l.pedidoCliente ?? l.vendaCliente ?? "").split(" ")[0] ?? "",
      endCliente: l.pedidoEndereco ? enderecoTexto(l.pedidoEndereco as EnderecoSnapshot) : (l.vendaEndereco ?? ""),
      distanciaKm: 0,
      tempoMin: l.pedidoPrevisao ?? 0,
      valor: numero(l.job.earningAmount),
      gorjeta: 0,
      itens: itens.filter((i) => i.orderId === l.job.orderId).map((i) => `${i.quantidade}x ${i.nome}`),
      status: statusEntrega[l.job.status],
      criadoEm: l.job.createdAt.toISOString(),
    }));
  });
}

export async function perfil(ctx: AuthContext) {
  const c = await meuCadastro(ctx);
  const [docs, ativo, totais] = await withRls(rlsFromContext(ctx), async (tx) => Promise.all([
    tx.select({ status: courierDocuments.status, motivo: courierDocuments.reviewNote }).from(courierDocuments).where(eq(courierDocuments.courierId, c.courier.id)),
    tx.select({ id: deliveryJobs.id }).from(deliveryJobs).where(and(
      eq(deliveryJobs.courierId, c.courier.id), notInArray(deliveryJobs.status, ["offered", "delivered", "declined", "cancelled"]),
    )).limit(1),
    tx.select({ total: sql<number>`count(*)::int` }).from(deliveryJobs).where(and(eq(deliveryJobs.courierId, c.courier.id), eq(deliveryJobs.status, "delivered"))),
  ]));
  const reprovado = docs.find((d) => d.status === "rejected");
  const cadastroStatus = reprovado ? "reprovado"
    : docs.length && docs.every((d) => d.status === "approved") && c.courier.status === "active" ? "aprovado"
    : docs.length ? "analise" : "pendente";
  return {
    id: c.courier.id,
    nome: c.nome,
    cpf: "",
    telefone: c.courier.phone ?? "",
    email: c.email,
    veiculo: "moto",
    tipoEntrega: [c.courier.type === "own" ? "fixo" : "nuvem"],
    regiao: "",
    status: ativo.length ? "em_entrega" : c.courier.isOnline ? "online" : "offline",
    fotoUrl: null,
    avaliacao: null,
    totalEntregas: totais[0]?.total ?? 0,
    banco: "", agencia: "", conta: "", digitoConta: "", tipoConta: "corrente",
    cadastroStatus,
    motivoReprovacao: reprovado?.motivo ?? null,
  };
}

export const statusSchema = z.object({ status: z.enum(["online", "offline"], "Status inválido.") });

export async function alterarStatus(ctx: AuthContext, status: "online" | "offline", meta: RequestMeta) {
  await setCourierAvailability(ctx, { isOnline: status === "online" }, meta);
}

export async function disponiveis(ctx: AuthContext) {
  const c = await meuCadastro(ctx);
  return carregarEntregas(ctx, c.courier.id, ["offered"]);
}

export async function atual(ctx: AuthContext) {
  const c = await meuCadastro(ctx);
  const [e] = await carregarEntregas(ctx, c.courier.id, ["accepted", "picked_up", "in_transit"]);
  return e ?? null;
}

export async function historico(ctx: AuthContext) {
  const c = await meuCadastro(ctx);
  return carregarEntregas(ctx, c.courier.id, "historico");
}

async function agir(ctx: AuthContext, jobId: string, action: "accept" | "decline" | "pickup" | "transit" | "deliver", meta: RequestMeta, codigo = "", recebedor = "") {
  const c = await meuCadastro(ctx);
  await performCourierJobAction(ctx, { jobId, action, confirmationCode: codigo, recipientName: recebedor }, meta);
  const [e] = await carregarEntregas(ctx, c.courier.id, ["accepted", "picked_up", "in_transit", "delivered", "declined", "cancelled"], jobId);
  if (!e) throw new NotFoundError("Corrida não encontrada.");
  return e;
}

export const aceitar = (ctx: AuthContext, id: string, meta: RequestMeta) => agir(ctx, id, "accept", meta);

export const avancoSchema = z.object({ status: z.enum(["coletando", "entregando"], "Use \"Concluir\" para finalizar a entrega.") });

export const avancar = (ctx: AuthContext, id: string, status: "coletando" | "entregando", meta: RequestMeta) =>
  agir(ctx, id, status === "coletando" ? "pickup" : "transit", meta);

export const conclusaoSchema = z.object({
  codigoConfirmacao: z.string().trim().regex(/^\d{5}$/, "Peça ao cliente o código de 5 dígitos."),
  recebedor: z.string().trim().max(120).optional(),
});

/** Sem nome informado, quem recebe é o titular do pedido — é ele quem tem o código. */
export async function concluir(ctx: AuthContext, id: string, codigo: string, meta: RequestMeta, recebedor?: string) {
  let nome = recebedor && recebedor.length >= 2 ? recebedor : "";
  if (!nome) {
    const [r] = await withRls(rlsFromContext(ctx), (tx) =>
      tx.select({ pedido: orders.customerName, venda: posSales.customerName }).from(deliveryJobs)
        .leftJoin(orders, eq(orders.id, deliveryJobs.orderId)).leftJoin(posSales, eq(posSales.id, deliveryJobs.posSaleId))
        .where(eq(deliveryJobs.id, id)).limit(1));
    nome = (r?.pedido ?? r?.venda ?? "").trim() || "Titular do pedido";
  }
  return agir(ctx, id, "deliver", meta, codigo, nome.slice(0, 120));
}

export const cancelamentoSchema = z.object({ motivo: z.string().trim().max(500).default("") });

export async function cancelar(ctx: AuthContext, id: string, meta: RequestMeta) {
  const c = await meuCadastro(ctx);
  const [e] = await carregarEntregas(ctx, c.courier.id, ["offered", "accepted", "picked_up", "in_transit"], id);
  if (!e) throw new NotFoundError("Corrida não encontrada.");
  if (e.status !== "disponivel") throw new ConflictError("Depois de aceitar, só a loja pode cancelar a corrida. Fale com a loja pelo telefone.");
  await agir(ctx, id, "decline", meta);
}

const inicioDoDia = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export async function ganhos(ctx: AuthContext) {
  const c = await meuCadastro(ctx);
  const hoje = inicioDoDia();
  const semana = new Date(hoje.getTime() - ((hoje.getDay() + 6) % 7) * 86_400_000);
  const mes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  const desde = new Date(Math.min(mes.getTime(), hoje.getTime() - 6 * 86_400_000));
  const linhas = await withRls(rlsFromContext(ctx), (tx) =>
    tx.select({ valor: deliveryJobs.earningAmount, em: deliveryJobs.deliveredAt }).from(deliveryJobs).where(and(
      eq(deliveryJobs.courierId, c.courier.id), eq(deliveryJobs.status, "delivered"), gte(deliveryJobs.deliveredAt, desde),
    )),
  );
  const [total] = await withRls(rlsFromContext(ctx), (tx) =>
    tx.select({ v: sql<string>`coalesce(sum(${deliveryJobs.earningAmount}), 0)` }).from(deliveryJobs)
      .where(and(eq(deliveryJobs.courierId, c.courier.id), eq(deliveryJobs.status, "delivered"))),
  );
  const soma = (de: Date) => linhas.filter((l) => l.em && l.em >= de).reduce((s, l) => s + numero(l.valor), 0);
  const conta = (de: Date) => linhas.filter((l) => l.em && l.em >= de).length;
  const porDia = Array.from({ length: 7 }, (_, i) => {
    const dia = new Date(hoje.getTime() - (6 - i) * 86_400_000);
    const fim = new Date(dia.getTime() + 86_400_000);
    return {
      dia: dia.toLocaleDateString("pt-BR", { weekday: "short", timeZone: "America/Sao_Paulo" }).replace(".", ""),
      valor: Math.round(linhas.filter((l) => l.em && l.em >= dia && l.em < fim).reduce((s, l) => s + numero(l.valor), 0) * 100) / 100,
    };
  });
  return {
    saldoDisponivel: numero(total?.v),
    ganhosHoje: soma(hoje), ganhosSemana: soma(semana), ganhosMes: soma(mes),
    entregasHoje: conta(hoje), entregasSemana: conta(semana),
    porDia,
    ultimosRepasses: [],
  };
}

export function saqueIndisponivel(): never {
  throw new NaoConfigurado("Saques precisam de um provedor de pagamento (PIX de saída). Configure o gateway para liberar.");
}

export function veiculoIndisponivel(): never {
  throw new NaoConfigurado("O cadastro de veículo ainda não está disponível.");
}

export function cadastroIndisponivel(): never {
  throw new NaoConfigurado("O cadastro pelo app precisa de um provedor de SMS e de armazenamento de documentos. Por enquanto a loja cadastra o entregador.");
}

export async function regioes() {
  const linhas = await db.selectDistinct({ cidade: storeSettings.city }).from(storeSettings)
    .innerJoin(stores, eq(stores.id, storeSettings.storeId)).innerJoin(tenants, eq(tenants.id, stores.tenantId))
    .where(and(eq(stores.status, "approved"), eq(tenants.status, "active")));
  return linhas.map((l) => l.cidade).filter(Boolean).sort((a, b) => a.localeCompare(b, "pt-BR"));
}

/** Códigos COMPE dos principais bancos e instituições de pagamento do Brasil. */
export const bancos = [
  ["001", "Banco do Brasil"], ["033", "Santander"], ["104", "Caixa Econômica Federal"], ["237", "Bradesco"],
  ["341", "Itaú Unibanco"], ["260", "Nu Pagamentos (Nubank)"], ["077", "Banco Inter"], ["336", "C6 Bank"],
  ["290", "PagSeguro (PagBank)"], ["323", "Mercado Pago"], ["380", "PicPay"], ["208", "BTG Pactual"],
  ["756", "Sicoob"], ["748", "Sicredi"], ["041", "Banrisul"], ["212", "Banco Original"], ["655", "Neon / Votorantim"],
  ["403", "Cora"], ["197", "Stone"], ["422", "Safra"],
].map(([codigo, nome]) => ({ codigo: codigo!, nome: nome! }));

export const suporteSchema = z.object({
  assunto: z.string().trim().min(3, "Informe o assunto.").max(120),
  mensagem: z.string().trim().min(5, "Descreva o problema.").max(2000),
});

export async function abrirSuporte(ctx: AuthContext, d: z.infer<typeof suporteSchema>) {
  await withRls(rlsFromContext(ctx), (tx) =>
    tx.insert(supportTickets).values({
      tenantId: ctx.tenantId ?? null, requesterUserId: ctx.userId, requesterType: "courier", subject: d.assunto, message: d.mensagem,
    }));
}
