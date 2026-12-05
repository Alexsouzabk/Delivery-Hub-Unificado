import "server-only";
import { and, desc, eq, gte, ilike, inArray, lt, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { withRls } from "@/db";
import { orderItems, orderStatusHistory, orders, paymentTransactions, products, storeCoupons, storeReviews } from "@/db/schema";
import { ConflictError, NotFoundError, pgErrorCode } from "@/lib/errors";
import { requirePermission, requireTenantId, type AuthContext } from "@/lib/permissions";
import type { RequestMeta } from "@/modules/audit/service";
import { rlsFromContext } from "@/modules/auth/context";
import { deleteProduct, listProducts, saveProduct } from "@/modules/catalog/service";
import { transitionOrder } from "@/modules/orders/service";
import { getStoreCategories, getStoreSettings, updateStoreCategories, updateStoreSettings } from "@/modules/stores/service";
import { dinheiro, enderecoTexto, numero, paraStatusPagamento, paraStatusPedido, type EnderecoSnapshot } from "./mapeamento";

const slugify = (texto: string) =>
  texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "item";

/* ── Loja ─────────────────────────────────────────────── */

async function notaDaLoja(ctx: AuthContext, storeId: string) {
  const [r] = await withRls(rlsFromContext(ctx), (tx) =>
    tx.select({ nota: sql<string | null>`avg(${storeReviews.rating})`, total: sql<number>`count(*)::int` })
      .from(storeReviews).where(eq(storeReviews.storeId, storeId)),
  );
  return { nota: r?.nota == null ? null : Math.round(Number(r.nota) * 10) / 10, total: r?.total ?? 0 };
}

export async function obterLoja(ctx: AuthContext) {
  const { store, settings } = await getStoreSettings(ctx);
  const [{ categories: cats }, nota] = await Promise.all([getStoreCategories(ctx), notaDaLoja(ctx, store.id)]);
  const principal = cats.find((c) => c.selected);
  return {
    id: store.id,
    nome: store.name,
    descricao: settings?.description ?? "",
    culinaria: principal?.name ?? "",
    telefone: settings?.phone ?? "",
    email: "",
    cnpj: "",
    endereco: {
      cep: settings?.postalCode ?? "", logradouro: settings?.address ?? "", numero: "", bairro: "",
      cidade: settings?.city ?? "", uf: settings?.state ?? "",
    },
    horaAbertura: "",
    horaFechamento: "",
    tempoEntregaMin: numero(settings?.estimatedDeliveryMinutes),
    taxaEntrega: numero(settings?.deliveryFee),
    pedidoMinimo: numero(settings?.minimumOrderAmount),
    icone: principal ? slugify(principal.name) : "loja",
    logoUrl: null,
    capaUrl: null,
    nota: nota.nota,
    totalAvaliacoes: nota.total,
    aberta: store.status === "approved",
    aceitandoPedidos: settings?.acceptingOrders ?? false,
    dadosBancarios: { banco: "", tipoConta: "corrente" as const, agencia: "", conta: "", digito: "" },
  };
}

export const lojaSchema = z.object({
  nome: z.string().trim().min(2, "Informe o nome da loja").max(120),
  descricao: z.string().trim().max(500).default(""),
  telefone: z.string().trim().max(40).default(""),
  endereco: z.object({
    cep: z.string().trim().max(20).default(""),
    logradouro: z.string().trim().max(150).default(""),
    numero: z.string().trim().max(20).default(""),
    bairro: z.string().trim().max(80).default(""),
    cidade: z.string().trim().max(100).default(""),
    uf: z.string().trim().max(80).default(""),
  }),
  tempoEntregaMin: z.coerce.number().int().min(1).max(999),
  taxaEntrega: z.coerce.number().min(0).max(9999),
  pedidoMinimo: z.coerce.number().min(0).max(99999),
  aceitandoPedidos: z.boolean().optional(),
});

async function salvarLoja(ctx: AuthContext, mudar: (atual: Awaited<ReturnType<typeof getStoreSettings>>) => Parameters<typeof updateStoreSettings>[1], meta: RequestMeta) {
  const atual = await getStoreSettings(ctx);
  await updateStoreSettings(ctx, mudar(atual), meta);
  return obterLoja(ctx);
}

const base = ({ store, settings }: Awaited<ReturnType<typeof getStoreSettings>>) => ({
  storeName: store.name,
  storeSlug: store.slug,
  description: settings?.description ?? "",
  phone: settings?.phone ?? null,
  address: settings?.address ?? "",
  city: settings?.city ?? "",
  state: settings?.state ?? "",
  postalCode: settings?.postalCode ?? "",
  latitude: settings?.latitude ?? "",
  longitude: settings?.longitude ?? "",
  defaultCourierEarning: settings?.defaultCourierEarning ?? "0.00",
  deliveryFee: settings?.deliveryFee ?? "0.00",
  minimumOrderAmount: settings?.minimumOrderAmount ?? "0.00",
  estimatedDeliveryMinutes: String(settings?.estimatedDeliveryMinutes ?? "40"),
  acceptingOrders: settings?.acceptingOrders ?? false,
});

export function atualizarLoja(ctx: AuthContext, d: z.infer<typeof lojaSchema>, meta: RequestMeta) {
  return salvarLoja(ctx, (atual) => {
    const e = d.endereco;
    const logradouro = [e.logradouro, e.numero].filter(Boolean).join(", ") + (e.bairro ? ` - ${e.bairro}` : "");
    return {
      ...base(atual),
      storeName: d.nome,
      description: d.descricao,
      phone: d.telefone || null,
      address: logradouro.slice(0, 200),
      city: e.cidade,
      state: e.uf,
      postalCode: e.cep,
      deliveryFee: dinheiro(d.taxaEntrega),
      minimumOrderAmount: dinheiro(d.pedidoMinimo),
      estimatedDeliveryMinutes: String(d.tempoEntregaMin),
      acceptingOrders: d.aceitandoPedidos ?? base(atual).acceptingOrders,
    };
  }, meta);
}

export const statusLojaSchema = z.object({ aberta: z.boolean().optional(), aceitandoPedidos: z.boolean().optional() });

export function alterarStatusLoja(ctx: AuthContext, d: z.infer<typeof statusLojaSchema>, meta: RequestMeta) {
  const aceitando = d.aceitandoPedidos ?? d.aberta;
  if (aceitando === undefined) throw new ConflictError("Informe o novo status da loja.");
  return salvarLoja(ctx, (atual) => ({ ...base(atual), acceptingOrders: aceitando }), meta);
}

/* ── Pedidos ──────────────────────────────────────────── */

const filtrosStatus: Record<string, string[]> = {
  pendente: ["received"], confirmado: ["confirmed"], preparando: ["preparing"], pronto: ["ready", "awaiting_courier"],
  saiu_entrega: ["picked_up", "in_transit"], entregue: ["delivered"], cancelado: ["cancelled"],
};

const metodoPorProvedor: Record<string, string> = { pix_direct: "pix", card_acquirer: "cartao_app", manual: "dinheiro_loja" };

export async function listarPedidos(ctx: AuthContext, status = "", busca = "", ids?: string[]) {
  requirePermission(ctx, "orders:read");
  const tenantId = requireTenantId(ctx);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const condicoes: SQL[] = [eq(orders.tenantId, tenantId)];
    if (ctx.storeId) condicoes.push(eq(orders.storeId, ctx.storeId));
    if (ids) condicoes.push(inArray(orders.id, ids));
    const filtro = filtrosStatus[status];
    if (filtro) condicoes.push(inArray(orders.status, filtro as (typeof orders.status.enumValues)[number][]));
    const termo = busca.trim();
    if (termo) condicoes.push(or(ilike(orders.publicNumber, `%${termo}%`), ilike(orders.customerName, `%${termo}%`))!);
    const lista = await tx.select().from(orders).where(and(...condicoes)).orderBy(desc(orders.createdAt)).limit(200);
    if (!lista.length) return [];
    const pedidoIds = lista.map((p) => p.id);
    const [itens, pagamentos] = await Promise.all([
      tx.select().from(orderItems).where(inArray(orderItems.orderId, pedidoIds)),
      tx.select({ orderId: paymentTransactions.orderId, provider: paymentTransactions.provider })
        .from(paymentTransactions).where(inArray(paymentTransactions.orderId, pedidoIds)),
    ]);
    return lista.map((p) => ({
      id: p.id,
      codigo: p.publicNumber,
      lojaId: p.storeId,
      lojaNome: p.storeName,
      clienteNome: p.customerName,
      clienteTelefone: p.customerPhone ?? "",
      enderecoEntrega: enderecoTexto(p.deliveryAddress as EnderecoSnapshot | null),
      itens: itens.filter((i) => i.orderId === p.id).map((i) => ({
        produtoId: i.productId ?? "", nome: i.productName, quantidade: i.quantity, precoUnitario: numero(i.unitPrice),
      })),
      valorItens: numero(p.subtotal),
      taxaEntrega: numero(p.deliveryFee),
      desconto: Math.max(0, Math.round((numero(p.subtotal) + numero(p.deliveryFee) - numero(p.total)) * 100) / 100),
      total: numero(p.total),
      status: paraStatusPedido(p.status),
      metodoPagamento: metodoPorProvedor[pagamentos.find((t) => t.orderId === p.id)?.provider ?? ""] ?? "pix",
      statusPagamento: paraStatusPagamento(p.paymentStatus),
      criadoEm: p.createdAt.toISOString(),
      previsaoMin: p.estimatedDeliveryMinutes ?? null,
      observacoes: p.customerNote ?? undefined,
      entregador: null,
    }));
  });
}

export const statusPedidoSchema = z.object({
  status: z.enum(["confirmado", "preparando", "pronto", "cancelado"], "Status inválido para a loja."),
  motivo: z.string().trim().max(500).optional(),
});

const proximoStatus = { confirmado: "confirmed", preparando: "preparing", pronto: "ready", cancelado: "cancelled" } as const;

export async function alterarStatusPedido(ctx: AuthContext, id: string, d: z.infer<typeof statusPedidoSchema>, meta: RequestMeta) {
  await transitionOrder(ctx, id, proximoStatus[d.status], d.motivo ?? null, meta);
  const [pedido] = await listarPedidos(ctx, "", "", [id]);
  if (!pedido) throw new NotFoundError("Pedido não encontrado.");
  return pedido;
}

/* ── Categorias (globais da plataforma, habilitadas por loja) ── */

async function contagemPorCategoria(ctx: AuthContext) {
  const { products: lista } = await listProducts(ctx);
  const mapa = new Map<string, number>();
  for (const p of lista) mapa.set(p.categoryId, (mapa.get(p.categoryId) ?? 0) + 1);
  return mapa;
}

export async function listarCategorias(ctx: AuthContext) {
  const [{ categories: cats }, contagem] = await Promise.all([getStoreCategories(ctx), contagemPorCategoria(ctx)]);
  return cats.filter((c) => c.selected).map((c) => ({ id: c.id, nome: c.name, icone: slugify(c.name), totalProdutos: contagem.get(c.id) ?? 0 }));
}

export const categoriaSchema = z.object({ nome: z.string().trim().min(2, "Informe o nome da categoria").max(80), icone: z.string().max(40).optional() });

export async function habilitarCategoria(ctx: AuthContext, nome: string, meta: RequestMeta) {
  const { categories: cats } = await getStoreCategories(ctx);
  const alvo = cats.find((c) => slugify(c.name) === slugify(nome));
  if (!alvo) throw new ConflictError("Essa categoria não existe na plataforma. Escolha uma categoria disponível ou peça ao administrador para criá-la.");
  if (!alvo.selected) await updateStoreCategories(ctx, [...cats.filter((c) => c.selected).map((c) => c.id), alvo.id], meta);
  return (await listarCategorias(ctx)).find((c) => c.id === alvo.id)!;
}

export function categoriaGlobal(): never {
  throw new ConflictError("As categorias são definidas pela plataforma e não podem ser renomeadas pela loja.");
}

export async function desabilitarCategoria(ctx: AuthContext, id: string, meta: RequestMeta) {
  const { categories: cats } = await getStoreCategories(ctx);
  await updateStoreCategories(ctx, cats.filter((c) => c.selected && c.id !== id).map((c) => c.id), meta);
}

/* ── Produtos ─────────────────────────────────────────── */

async function vendasPorProduto(ctx: AuthContext) {
  const linhas = await withRls(rlsFromContext(ctx), (tx) =>
    tx.select({ id: orderItems.productId, total: sql<number>`coalesce(sum(${orderItems.quantity}), 0)::int` })
      .from(orderItems).innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(and(eq(orders.tenantId, requireTenantId(ctx)), eq(orders.status, "delivered")))
      .groupBy(orderItems.productId),
  );
  return new Map(linhas.map((l) => [l.id, l.total]));
}

export async function listarProdutos(ctx: AuthContext) {
  const [{ products: lista }, vendas] = await Promise.all([listProducts(ctx), vendasPorProduto(ctx)]);
  return lista.map((p) => ({
    id: p.id,
    nome: p.name,
    descricao: p.description,
    preco: numero(p.price),
    precoOriginal: null,
    categoriaId: p.categoryId,
    icone: slugify(p.categoryName),
    imagemUrl: p.imageUrl,
    disponivel: p.isAvailable,
    destaque: false,
    nota: null,
    totalVendas: vendas.get(p.id) ?? 0,
    estoque: 0,
    tempoPreparoMin: p.preparationTimeMinutes,
  }));
}

export const produtoSchema = z.object({
  nome: z.string().trim().min(2, "Informe o nome do produto").max(120),
  descricao: z.string().trim().max(1000).default(""),
  preco: z.coerce.number().positive("Informe um preço válido").max(99999999),
  categoriaId: z.uuid("Selecione uma categoria"),
  imagemUrl: z.string().trim().nullish(),
  disponivel: z.boolean().default(true),
  tempoPreparoMin: z.coerce.number().int().min(1).max(180).default(20),
});

async function gravarProduto(ctx: AuthContext, id: string | null, d: z.infer<typeof produtoSchema>, meta: RequestMeta) {
  const imagem = d.imagemUrl ?? "";
  if (imagem && !imagem.startsWith("https://")) throw new ConflictError("A imagem deve usar HTTPS.");
  const salvo = await saveProduct(ctx, {
    id, categoryId: d.categoriaId, name: d.nome, slug: slugify(d.nome), description: d.descricao,
    price: dinheiro(d.preco), preparationTimeMinutes: d.tempoPreparoMin, imageUrl: imagem || null, isAvailable: d.disponivel,
  }, meta);
  const produto = (await listarProdutos(ctx)).find((p) => p.id === salvo.id);
  if (!produto) throw new NotFoundError("Produto não encontrado.");
  return produto;
}

export const criarProduto = (ctx: AuthContext, d: z.infer<typeof produtoSchema>, meta: RequestMeta) => gravarProduto(ctx, null, d, meta);

export async function atualizarProduto(ctx: AuthContext, id: string, parcial: Record<string, unknown>, meta: RequestMeta) {
  const atual = (await listarProdutos(ctx)).find((p) => p.id === id);
  if (!atual) throw new NotFoundError("Produto não encontrado.");
  const d = produtoSchema.parse({ ...atual, ...parcial });
  return gravarProduto(ctx, id, d, meta);
}

export const excluirProduto = (ctx: AuthContext, id: string, meta: RequestMeta) => deleteProduct(ctx, id, meta).then(() => undefined);

/* ── Cupons ───────────────────────────────────────────── */

const tipoParaApi = { percentage: "percentual", fixed_amount: "valor_fixo", free_delivery: "frete_gratis" } as const;
const tipoParaBanco = { percentual: "percentage", valor_fixo: "fixed_amount", frete_gratis: "free_delivery" } as const;

function paraCupom(c: typeof storeCoupons.$inferSelect) {
  return {
    id: c.id, codigo: c.code, tipo: tipoParaApi[c.type], valor: numero(c.value), pedidoMinimo: numero(c.minimumOrderAmount),
    limiteUso: c.usageLimit, usos: c.usageCount, validoDe: c.validFrom.toISOString(), validoAte: c.validUntil.toISOString(), ativo: c.isActive,
  };
}

export const cupomSchema = z.object({
  codigo: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,30}$/, "Use de 3 a 30 letras, números, - ou _."),
  tipo: z.enum(["percentual", "valor_fixo", "frete_gratis"]),
  valor: z.coerce.number().min(0),
  pedidoMinimo: z.coerce.number().min(0).default(0),
  limiteUso: z.coerce.number().int().min(0).default(0),
  validoDe: z.coerce.date(),
  validoAte: z.coerce.date(),
  ativo: z.boolean().default(true),
}).refine((c) => c.validoAte > c.validoDe, { message: "A validade final deve ser depois da inicial.", path: ["validoAte"] })
  .refine((c) => c.tipo !== "percentual" || (c.valor >= 1 && c.valor <= 100), { message: "Percentual entre 1 e 100.", path: ["valor"] });

async function lojaAtual(ctx: AuthContext) {
  const { store } = await getStoreSettings(ctx);
  return { tenantId: requireTenantId(ctx), storeId: store.id };
}

export async function listarCupons(ctx: AuthContext) {
  const { storeId } = await lojaAtual(ctx);
  const linhas = await withRls(rlsFromContext(ctx), (tx) =>
    tx.select().from(storeCoupons).where(eq(storeCoupons.storeId, storeId)).orderBy(desc(storeCoupons.createdAt)),
  );
  return linhas.map(paraCupom);
}

function valoresCupom(d: z.infer<typeof cupomSchema>) {
  return {
    code: d.codigo, type: tipoParaBanco[d.tipo], value: dinheiro(d.tipo === "frete_gratis" ? 0 : d.valor),
    minimumOrderAmount: dinheiro(d.pedidoMinimo), usageLimit: d.limiteUso, validFrom: d.validoDe, validUntil: d.validoAte, isActive: d.ativo,
  };
}

async function comConflitoDeCodigo<T>(fn: () => Promise<T>) {
  try {
    return await fn();
  } catch (error) {
    if (pgErrorCode(error) === "23505") throw new ConflictError("Já existe um cupom com esse código.");
    throw error;
  }
}

export async function criarCupom(ctx: AuthContext, d: z.infer<typeof cupomSchema>) {
  requirePermission(ctx, "stores:update");
  const { tenantId, storeId } = await lojaAtual(ctx);
  return comConflitoDeCodigo(async () => {
    const [c] = await withRls(rlsFromContext(ctx), (tx) =>
      tx.insert(storeCoupons).values({ ...valoresCupom(d), tenantId, storeId }).returning(),
    );
    return paraCupom(c!);
  });
}

export async function atualizarCupom(ctx: AuthContext, id: string, parcial: Record<string, unknown>) {
  requirePermission(ctx, "stores:update");
  const atual = (await listarCupons(ctx)).find((c) => c.id === id);
  if (!atual) throw new NotFoundError("Cupom não encontrado.");
  const d = cupomSchema.parse({ ...atual, ...parcial });
  return comConflitoDeCodigo(async () => {
    const [c] = await withRls(rlsFromContext(ctx), (tx) =>
      tx.update(storeCoupons).set({ ...valoresCupom(d), updatedAt: new Date() }).where(eq(storeCoupons.id, id)).returning(),
    );
    if (!c) throw new NotFoundError("Cupom não encontrado.");
    return paraCupom(c);
  });
}

export async function excluirCupom(ctx: AuthContext, id: string) {
  requirePermission(ctx, "stores:update");
  const { storeId } = await lojaAtual(ctx);
  const apagados = await withRls(rlsFromContext(ctx), (tx) =>
    tx.delete(storeCoupons).where(and(eq(storeCoupons.id, id), eq(storeCoupons.storeId, storeId))).returning({ id: storeCoupons.id }),
  );
  if (!apagados.length) throw new NotFoundError("Cupom não encontrado.");
}

/* ── Avaliações ───────────────────────────────────────── */

function paraAvaliacao(a: typeof storeReviews.$inferSelect) {
  return {
    id: a.id, clienteNome: a.customerName.split(" ")[0] ?? a.customerName, nota: a.rating, comentario: a.comment,
    criadoEm: a.createdAt.toISOString(), itens: a.itemsSummary, resposta: a.reply,
  };
}

export async function listarAvaliacoes(ctx: AuthContext) {
  const { storeId } = await lojaAtual(ctx);
  const linhas = await withRls(rlsFromContext(ctx), (tx) =>
    tx.select().from(storeReviews).where(eq(storeReviews.storeId, storeId)).orderBy(desc(storeReviews.createdAt)).limit(300),
  );
  return linhas.map(paraAvaliacao);
}

export const respostaSchema = z.object({ resposta: z.string().trim().min(1, "Escreva uma resposta.").max(1000) });

export async function responderAvaliacao(ctx: AuthContext, id: string, resposta: string) {
  requirePermission(ctx, "stores:update");
  const { storeId } = await lojaAtual(ctx);
  const [a] = await withRls(rlsFromContext(ctx), (tx) =>
    tx.update(storeReviews).set({ reply: resposta, repliedAt: new Date(), repliedByUserId: ctx.userId })
      .where(and(eq(storeReviews.id, id), eq(storeReviews.storeId, storeId))).returning(),
  );
  if (!a) throw new NotFoundError("Avaliação não encontrada.");
  return paraAvaliacao(a);
}

/* ── Financeiro e desempenho ──────────────────────────── */

function periodo(inicio?: string | null, fim?: string | null) {
  const hoje = new Date();
  const fimData = fim ? new Date(`${fim}T23:59:59.999-03:00`) : hoje;
  const inicioData = inicio ? new Date(`${inicio}T00:00:00-03:00`) : new Date(fimData.getTime() - 29 * 86_400_000);
  if (Number.isNaN(inicioData.getTime()) || Number.isNaN(fimData.getTime()) || inicioData > fimData) {
    throw new ConflictError("Período inválido.");
  }
  return { inicio: inicioData, fim: fimData };
}

export async function financeiro(ctx: AuthContext, inicio?: string | null, fim?: string | null) {
  requirePermission(ctx, "orders:read");
  const { storeId } = await lojaAtual(ctx);
  const p = periodo(inicio, fim);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const noPeriodo = and(eq(orders.storeId, storeId), gte(orders.createdAt, p.inicio), lt(orders.createdAt, p.fim));
    const [v] = await tx.select({
      bruto: sql<string>`coalesce(sum(${orders.total}) FILTER (WHERE ${orders.status} = 'delivered'), 0)`,
      subtotal: sql<string>`coalesce(sum(${orders.subtotal}) FILTER (WHERE ${orders.status} = 'delivered'), 0)`,
      concluidas: sql<number>`count(*) FILTER (WHERE ${orders.status} = 'delivered')::int`,
      canceladas: sql<number>`count(*) FILTER (WHERE ${orders.status} = 'cancelled')::int`,
    }).from(orders).where(noPeriodo);
    const [loja] = await tx.select({
      recebido: sql<string>`coalesce(sum(${paymentTransactions.amount}), 0)`,
      qtd: sql<number>`count(*)::int`,
      cartao: sql<string>`coalesce(sum(${paymentTransactions.amount}) FILTER (WHERE ${paymentTransactions.provider} = 'card_acquirer'), 0)`,
    }).from(paymentTransactions).where(and(
      eq(paymentTransactions.storeId, storeId), eq(paymentTransactions.status, "paid"),
      gte(paymentTransactions.createdAt, p.inicio), lt(paymentTransactions.createdAt, p.fim),
      sql`${paymentTransactions.provider} IN ('pix_direct', 'manual')`,
    ));
    const fees = await tx.execute<{ commission_percent: string; card_fee_percent: string }>(sql`SELECT * FROM app_current_store_fees()`);
    const comissaoPct = numero(fees.rows[0]?.commission_percent ?? null);
    const cartaoPct = numero(fees.rows[0]?.card_fee_percent ?? null);
    const subtotal = numero(v?.subtotal);
    const comissaoValor = Math.round(subtotal * comissaoPct) / 100;
    const taxaValor = Math.round(numero(loja?.cartao) * cartaoPct) / 100;
    return {
      periodoInicio: p.inicio.toISOString(),
      periodoFim: p.fim.toISOString(),
      totalBruto: numero(v?.bruto),
      vendasConcluidas: v?.concluidas ?? 0,
      vendasCanceladas: v?.canceladas ?? 0,
      repasseHoje: 0,
      repasseAgendado: Math.max(0, Math.round((subtotal - comissaoValor - taxaValor) * 100) / 100),
      proximoRepasse: null,
      comissaoPercentual: comissaoPct,
      comissaoValor,
      taxaTransacaoPercentual: cartaoPct,
      taxaTransacaoValor: taxaValor,
      recebidoNaLoja: numero(loja?.recebido),
      recebidoNaLojaQtd: loja?.qtd ?? 0,
      outrosLancamentos: 0,
      valorLiquido: Math.round((numero(v?.bruto) - comissaoValor - taxaValor) * 100) / 100,
      statusRepasse: subtotal > 0 ? ("pendente" as const) : null,
      pagoEm: null,
    };
  });
}

export async function desempenho(ctx: AuthContext, periodoSel: string) {
  requirePermission(ctx, "orders:read");
  const { storeId } = await lojaAtual(ctx);
  const agora = new Date();
  const inicio = periodoSel === "7d" ? new Date(agora.getTime() - 7 * 86_400_000)
    : periodoSel === "mes" ? new Date(agora.getFullYear(), agora.getMonth(), 1)
    : new Date(agora.getTime() - 30 * 86_400_000);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const noPeriodo = and(eq(orders.storeId, storeId), gte(orders.createdAt, inicio));
    const [r] = await tx.select({
      vendas: sql<number>`count(*) FILTER (WHERE ${orders.status} = 'delivered')::int`,
      valor: sql<string>`coalesce(sum(${orders.total}) FILTER (WHERE ${orders.status} = 'delivered'), 0)`,
      todos: sql<number>`count(*)::int`,
      cancelados: sql<number>`count(*) FILTER (WHERE ${orders.status} = 'cancelled')::int`,
    }).from(orders).where(noPeriodo);
    const horarios = await tx.select({
      faixa: sql<string>`lpad(extract(hour FROM ${orders.createdAt} AT TIME ZONE 'America/Sao_Paulo')::int::text, 2, '0') || 'h'`,
      vendas: sql<number>`count(*)::int`,
    }).from(orders).where(and(noPeriodo, eq(orders.status, "delivered"))).groupBy(sql`1`).orderBy(sql`1`);
    const pagamentos = await tx.select({ metodo: paymentTransactions.provider, vendas: sql<number>`count(*)::int` })
      .from(paymentTransactions)
      .where(and(eq(paymentTransactions.storeId, storeId), eq(paymentTransactions.status, "paid"), gte(paymentTransactions.createdAt, inicio)))
      .groupBy(paymentTransactions.provider);
    const maisVendidos = await tx.select({
      produtoId: sql<string>`coalesce(${orderItems.productId}::text, '')`, nome: orderItems.productName,
      quantidade: sql<number>`sum(${orderItems.quantity})::int`,
    }).from(orderItems).innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(and(noPeriodo, eq(orders.status, "delivered")))
      .groupBy(orderItems.productId, orderItems.productName).orderBy(sql`3 DESC`).limit(10);
    const novos = await tx.execute<{ total: number }>(sql`
      SELECT count(*)::int AS total FROM (
        SELECT customer_user_id FROM orders WHERE store_id = ${storeId} AND customer_user_id IS NOT NULL
        GROUP BY customer_user_id HAVING min(created_at) >= ${inicio}
      ) c`);
    const [preparo] = await tx.select({
      minutos: sql<string | null>`avg(extract(epoch FROM (r.created_at - c.created_at)) / 60)`,
    }).from(sql`${orderStatusHistory} c`)
      .innerJoin(sql`${orderStatusHistory} r`, sql`r.order_id = c.order_id AND r.to_status = 'ready'`)
      .where(sql`c.to_status = 'confirmed' AND c.store_id = ${storeId} AND c.created_at >= ${inicio}`);
    const valor = numero(r?.valor);
    const vendas = r?.vendas ?? 0;
    const nomes: Record<string, string> = { pix_direct: "PIX", card_acquirer: "Cartão pelo app", manual: "Na entrega" };
    return {
      totalVendas: vendas,
      valorTotal: valor,
      ticketMedio: vendas ? Math.round((valor / vendas) * 100) / 100 : 0,
      novosClientes: novos.rows[0]?.total ?? 0,
      horarios,
      pagamentos: pagamentos.map((p) => ({ metodo: nomes[p.metodo] ?? p.metodo, vendas: p.vendas })),
      funil: { visitas: 0, visualizacoes: 0, sacola: 0, revisao: r?.todos ?? 0, concluidos: vendas },
      maisVendidos,
      tempoMedioPreparoMin: preparo?.minutos == null ? null : Math.round(Number(preparo.minutos)),
      taxaCancelamento: r?.todos ? Math.round((r.cancelados / r.todos) * 1000) / 10 : null,
    };
  });
}

