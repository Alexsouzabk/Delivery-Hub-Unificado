import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, withRls } from "@/db";
import {
  categories, customerAddresses, notifications, orderItems, orders, products, orderMessages, storeCategories, storeCoupons, storeReviews,
  storeSettings, stores, tenants,
} from "@/db/schema";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { NaoConfigurado, type ContextoCliente } from "@/lib/http";
import type { RequestMeta } from "@/modules/audit/service";
import { addCustomerAddress } from "@/modules/customers/service";
import { createCheckout } from "@/modules/orders/service";
import { numero, paraStatusPedido } from "./mapeamento";

const lojaPublica = [eq(stores.status, "approved"), eq(tenants.status, "active")];

async function categoriasDasLojas(storeIds: string[]) {
  if (!storeIds.length) return new Map<string, { nome: string; slug: string }>();
  const linhas = await db
    .select({ storeId: storeCategories.storeId, nome: categories.name, slug: categories.slug })
    .from(storeCategories)
    .innerJoin(categories, eq(categories.id, storeCategories.categoryId))
    .where(and(inArray(storeCategories.storeId, storeIds), eq(categories.isActive, true)))
    .orderBy(categories.name);
  const mapa = new Map<string, { nome: string; slug: string }>();
  for (const l of linhas) if (!mapa.has(l.storeId)) mapa.set(l.storeId, { nome: l.nome, slug: l.slug });
  return mapa;
}

async function avaliacoesDasLojas(storeIds: string[]) {
  const mapa = new Map<string, { nota: number; total: number }>();
  if (!storeIds.length) return mapa;
  const linhas = await db
    .select({ storeId: storeReviews.storeId, nota: sql<string>`avg(${storeReviews.rating})::numeric(3,2)`, total: sql<number>`count(*)::int` })
    .from(storeReviews)
    .where(inArray(storeReviews.storeId, storeIds))
    .groupBy(storeReviews.storeId);
  for (const l of linhas) mapa.set(l.storeId, { nota: Number(l.nota), total: l.total });
  return mapa;
}

export async function perfil(cliente: ContextoCliente) {
  return { id: cliente.id, nome: cliente.name, email: cliente.email, telefone: cliente.phone ?? "" };
}

export async function listarRestaurantes(busca = "", filtro = "") {
  const filtros = [...lojaPublica];
  const termo = busca.trim();
  if (termo) {
    const padrao = `%${termo.replace(/[%_\\]/g, "\\$&")}%`;
    filtros.push(or(
      ilike(stores.name, padrao),
      ilike(storeSettings.description, padrao),
      sql`EXISTS (SELECT 1 FROM products p WHERE p.store_id = ${stores.id} AND p.is_available AND p.name ILIKE ${padrao})`,
      sql`EXISTS (SELECT 1 FROM store_categories sc JOIN categories c ON c.id = sc.category_id WHERE sc.store_id = ${stores.id} AND c.name ILIKE ${padrao})`,
    )!);
  }
  if (filtro === "entrega_gratis") filtros.push(eq(storeSettings.deliveryFee, "0"));
  else if (/^[0-9a-f-]{36}$/i.test(filtro)) {
    filtros.push(sql`EXISTS (SELECT 1 FROM store_categories sc WHERE sc.store_id = ${stores.id} AND sc.category_id = ${filtro})`);
  }

  const vendas = sql<number>`(SELECT count(*) FROM orders o WHERE o.store_id = ${stores.id} AND o.status = 'delivered' AND o.created_at > now() - interval '30 days')`;
  const linhas = await db
    .select({
      id: stores.id, nome: stores.name, cidade: storeSettings.city, taxa: storeSettings.deliveryFee,
      tempo: storeSettings.estimatedDeliveryMinutes, aceitando: storeSettings.acceptingOrders, vendas,
    })
    .from(stores)
    .innerJoin(tenants, eq(tenants.id, stores.tenantId))
    .innerJoin(storeSettings, and(eq(storeSettings.storeId, stores.id), eq(storeSettings.tenantId, stores.tenantId)))
    .where(and(...filtros))
    .orderBy(desc(storeSettings.acceptingOrders), filtro === "populares" ? desc(vendas) : stores.name)
    .limit(100);

  const ids = linhas.map((l) => l.id);
  const [cats, notas] = await Promise.all([categoriasDasLojas(ids), avaliacoesDasLojas(ids)]);
  const lista = linhas.map((l) => ({
    id: l.id,
    nome: l.nome,
    culinaria: cats.get(l.id)?.nome ?? "",
    icone: cats.get(l.id)?.slug ?? "loja",
    capaUrl: null,
    nota: notas.get(l.id)?.nota ?? null,
    totalAvaliacoes: notas.get(l.id)?.total ?? 0,
    tempoMin: numero(l.tempo),
    taxaEntrega: numero(l.taxa),
    distanciaKm: null,
    bairro: l.cidade,
    aberta: l.aceitando,
  }));
  if (filtro === "avaliados") lista.sort((a, b) => (b.nota ?? -1) - (a.nota ?? -1));
  return lista;
}

async function lojaPublicaPorId(id: string) {
  const [loja] = await db
    .select({
      id: stores.id, tenantId: stores.tenantId, tenantSlug: tenants.slug, storeSlug: stores.slug, nome: stores.name,
      descricao: storeSettings.description, telefone: storeSettings.phone, endereco: storeSettings.address,
      cidade: storeSettings.city, uf: storeSettings.state, cep: storeSettings.postalCode, taxa: storeSettings.deliveryFee,
      minimo: storeSettings.minimumOrderAmount, tempo: storeSettings.estimatedDeliveryMinutes, aceitando: storeSettings.acceptingOrders,
    })
    .from(stores)
    .innerJoin(tenants, eq(tenants.id, stores.tenantId))
    .innerJoin(storeSettings, and(eq(storeSettings.storeId, stores.id), eq(storeSettings.tenantId, stores.tenantId)))
    .where(and(eq(stores.id, id), ...lojaPublica))
    .limit(1);
  if (!loja) throw new NotFoundError("Restaurante não encontrado.");
  return loja;
}

export async function obterRestaurante(id: string) {
  const loja = await lojaPublicaPorId(id);
  const [cats, notas] = await Promise.all([categoriasDasLojas([id]), avaliacoesDasLojas([id])]);
  return {
    id: loja.id,
    nome: loja.nome,
    descricao: loja.descricao,
    culinaria: cats.get(id)?.nome ?? "",
    telefone: loja.telefone ?? "",
    email: "",
    cnpj: "",
    endereco: { cep: loja.cep, logradouro: loja.endereco, numero: "", bairro: "", cidade: loja.cidade, uf: loja.uf },
    horaAbertura: "",
    horaFechamento: "",
    tempoEntregaMin: numero(loja.tempo),
    taxaEntrega: numero(loja.taxa),
    pedidoMinimo: numero(loja.minimo),
    icone: cats.get(id)?.slug ?? "loja",
    logoUrl: null,
    capaUrl: null,
    nota: notas.get(id)?.nota ?? null,
    totalAvaliacoes: notas.get(id)?.total ?? 0,
    aberta: loja.aceitando,
    aceitandoPedidos: loja.aceitando,
    dadosBancarios: { banco: "", tipoConta: "corrente", agencia: "", conta: "", digito: "" },
  };
}

const vendasProduto = sql<number>`(SELECT coalesce(sum(oi.quantity), 0)::int FROM order_items oi JOIN orders o ON o.id = oi.order_id
  WHERE oi.product_id = ${products.id} AND o.status = 'delivered')`;

function paraProduto(p: {
  id: string; nome: string; descricao: string; preco: string; categoriaId: string; categoriaSlug: string; imagemUrl: string | null;
  disponivel: boolean; preparo: number; vendas: number;
}) {
  return {
    id: p.id, nome: p.nome, descricao: p.descricao, preco: numero(p.preco), precoOriginal: null, categoriaId: p.categoriaId,
    icone: p.categoriaSlug, imagemUrl: p.imagemUrl, disponivel: p.disponivel, destaque: p.vendas > 0, nota: null,
    totalVendas: Number(p.vendas), estoque: 0, tempoPreparoMin: p.preparo,
  };
}

const colunasProduto = {
  id: products.id, nome: products.name, descricao: products.description, preco: products.price, categoriaId: products.categoryId,
  categoriaSlug: categories.slug, imagemUrl: products.imageUrl, disponivel: products.isAvailable,
  preparo: products.preparationTimeMinutes, vendas: vendasProduto,
};

export async function cardapio(id: string) {
  const loja = await lojaPublicaPorId(id);
  const itens = await db
    .select({ ...colunasProduto, categoriaNome: categories.name })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(and(eq(products.storeId, loja.id), eq(products.tenantId, loja.tenantId), eq(products.isAvailable, true), eq(categories.isActive, true)))
    .orderBy(categories.name, products.sortOrder, products.name);
  const cats = new Map<string, { id: string; nome: string; icone: string; totalProdutos: number }>();
  for (const p of itens) {
    const c = cats.get(p.categoriaId) ?? { id: p.categoriaId, nome: p.categoriaNome, icone: p.categoriaSlug, totalProdutos: 0 };
    c.totalProdutos += 1;
    cats.set(p.categoriaId, c);
  }
  return { categorias: [...cats.values()], produtos: itens.map(paraProduto) };
}

export async function destaques() {
  const itens = await db
    .select({ ...colunasProduto, lojaId: stores.id, lojaNome: stores.name })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .innerJoin(stores, and(eq(stores.id, products.storeId), eq(stores.tenantId, products.tenantId)))
    .innerJoin(tenants, eq(tenants.id, stores.tenantId))
    .where(and(eq(products.isAvailable, true), ...lojaPublica))
    .orderBy(desc(vendasProduto), desc(products.updatedAt))
    .limit(12);
  return itens.map((p) => ({ ...paraProduto(p), lojaId: p.lojaId, lojaNome: p.lojaNome }));
}

export async function culinarias() {
  const linhas = await db
    .select({ id: categories.id, nome: categories.name, icone: categories.slug })
    .from(categories)
    .where(and(eq(categories.isActive, true), sql`EXISTS (SELECT 1 FROM store_categories sc WHERE sc.category_id = ${categories.id})`))
    .orderBy(categories.name);
  return linhas;
}

export async function buscarCep(cep: string) {
  if (!/^\d{8}$/.test(cep)) throw new NotFoundError("CEP inválido.");
  const resp = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: AbortSignal.timeout(5000) }).catch(() => null);
  if (!resp?.ok) throw new ConflictError("Não foi possível consultar o CEP agora. Preencha o endereço manualmente.");
  const dados = (await resp.json()) as { erro?: boolean; logradouro?: string; bairro?: string; localidade?: string; uf?: string };
  if (dados.erro) throw new NotFoundError("CEP não encontrado.");
  return { cep, logradouro: dados.logradouro ?? "", bairro: dados.bairro ?? "", cidade: dados.localidade ?? "", uf: dados.uf ?? "" };
}

const apelidos = ["Casa", "Trabalho", "Hotel", "Outro"] as const;

function paraEnderecoCliente(e: typeof customerAddresses.$inferSelect) {
  return {
    id: e.id,
    apelido: (apelidos as readonly string[]).includes(e.label) ? e.label : "Outro",
    cep: e.postalCode, logradouro: e.street, numero: e.number, complemento: e.complement ?? "",
    bairro: e.neighborhood, cidade: e.city, uf: e.state, referencia: e.reference ?? "",
  };
}

export async function listarEnderecos(cliente: ContextoCliente) {
  const linhas = await withRls({ scope: "anonymous", userId: cliente.userId }, (tx) =>
    tx.select().from(customerAddresses).where(eq(customerAddresses.customerId, cliente.id))
      .orderBy(desc(customerAddresses.isDefault), desc(customerAddresses.createdAt)),
  );
  return linhas.map(paraEnderecoCliente);
}

export const enderecoSchema = z.object({
  apelido: z.enum(apelidos).default("Casa"),
  cep: z.string().trim().regex(/^\d{5}-?\d{3}$/, "CEP inválido."),
  logradouro: z.string().trim().min(2, "Informe a rua.").max(180),
  numero: z.string().trim().min(1, "Informe o número.").max(30),
  complemento: z.string().trim().max(120).optional().default(""),
  bairro: z.string().trim().min(2, "Informe o bairro.").max(100),
  cidade: z.string().trim().min(2, "Informe a cidade.").max(100),
  uf: z.string().trim().length(2, "UF inválida."),
  referencia: z.string().trim().max(200).optional().default(""),
});

export async function salvarEndereco(cliente: ContextoCliente, e: z.infer<typeof enderecoSchema>, meta: RequestMeta) {
  const existentes = await listarEnderecos(cliente);
  const { id } = await addCustomerAddress(cliente, {
    label: e.apelido, postalCode: e.cep.replace(/\D/g, ""), street: e.logradouro, number: e.numero,
    complement: e.complemento || null, neighborhood: e.bairro, city: e.cidade, state: e.uf.toUpperCase(),
    reference: e.referencia || null, isDefault: existentes.length === 0,
  }, meta);
  const [salvo] = await withRls({ scope: "anonymous", userId: cliente.userId }, (tx) =>
    tx.select().from(customerAddresses).where(eq(customerAddresses.id, id)).limit(1));
  if (!salvo) throw new NotFoundError("Endereço não encontrado.");
  return paraEnderecoCliente(salvo);
}

export const pedidoSchema = z.object({
  lojaId: z.uuid(),
  itens: z.array(z.object({ produtoId: z.uuid(), quantidade: z.number().int().min(1).max(50) })).min(1, "A sacola está vazia.").max(100),
  enderecoId: z.uuid("Selecione um endereço de entrega."),
  metodoPagamento: z.enum(["pix", "cartao_app", "dinheiro_loja", "cartao_loja"]),
  cartaoId: z.string().optional(),
  cupom: z.string().trim().max(40).optional(),
  observacoes: z.string().trim().max(1000).optional().default(""),
});

export async function criarPedido(cliente: ContextoCliente, d: z.infer<typeof pedidoSchema>, meta: RequestMeta) {
  if (d.metodoPagamento !== "pix") {
    throw new NaoConfigurado("No momento só aceitamos PIX. Pagamento com cartão depende da configuração do gateway.");
  }
  if (d.cupom) throw new ConflictError("A aplicação de cupons no pagamento ainda não está disponível. Finalize o pedido sem o cupom.");
  const loja = await lojaPublicaPorId(d.lojaId);
  const ids = [...new Set(d.itens.map((i) => i.produtoId))];
  const precos = await db
    .select({ id: products.id, preco: products.price })
    .from(products)
    .where(and(eq(products.storeId, loja.id), eq(products.tenantId, loja.tenantId), eq(products.isAvailable, true), inArray(products.id, ids)));
  const preco = new Map(precos.map((p) => [p.id, p.preco]));
  if (preco.size !== ids.length) throw new ConflictError("Um ou mais produtos não estão mais disponíveis nesta loja.");

  const [criado] = await createCheckout(cliente, {
    checkoutKey: randomUUID(),
    addressId: d.enderecoId,
    paymentMethod: "pix_direct",
    customerNote: d.observacoes,
    items: d.itens.map((i) => ({
      tenantSlug: loja.tenantSlug, storeSlug: loja.storeSlug, productId: i.produtoId, quantity: i.quantidade,
      expectedUnitPrice: preco.get(i.produtoId)!, expectedDeliveryFee: loja.taxa, note: "",
    })),
  }, meta);
  if (!criado) throw new Error("O pedido não foi criado.");

  const [pedido] = await withRls({ scope: "anonymous", userId: cliente.userId }, (tx) =>
    tx.select({ total: orders.total }).from(orders).where(eq(orders.id, criado.id)).limit(1));
  return { pedidoId: criado.id, codigo: criado.publicNumber, total: numero(pedido?.total) };
}

export async function meusPedidos(cliente: ContextoCliente) {
  return withRls({ scope: "anonymous", userId: cliente.userId }, async (tx) => {
    const lista = await tx
      .select({ id: orders.id, codigo: orders.publicNumber, lojaId: orders.storeId, lojaNome: orders.storeName, total: orders.total, status: orders.status, criadoEm: orders.createdAt })
      .from(orders)
      .where(eq(orders.customerUserId, cliente.userId))
      .orderBy(desc(orders.createdAt))
      .limit(100);
    if (!lista.length) return [];
    const itens = await tx
      .select({ orderId: orderItems.orderId, nome: orderItems.productName, quantidade: orderItems.quantity })
      .from(orderItems)
      .where(inArray(orderItems.orderId, lista.map((p) => p.id)));
    const cats = await categoriasDasLojas([...new Set(lista.map((p) => p.lojaId))]);
    const avaliados = await avaliacoesFeitas(lista.map((p) => p.id));
    return lista.map((p) => ({
      id: p.id,
      codigo: p.codigo,
      lojaNome: p.lojaNome,
      lojaIcone: cats.get(p.lojaId)?.slug ?? "loja",
      itensResumo: itens.filter((i) => i.orderId === p.id).map((i) => `${i.quantidade}x ${i.nome}`).join(", "),
      total: numero(p.total),
      status: paraStatusPedido(p.status),
      criadoEm: p.criadoEm.toISOString(),
      avaliado: avaliados.has(p.id),
    }));
  });
}

async function avaliacoesFeitas(orderIds: string[]) {
  if (!orderIds.length) return new Set<string>();
  const linhas = await db.select({ orderId: storeReviews.orderId }).from(storeReviews).where(inArray(storeReviews.orderId, orderIds));
  return new Set(linhas.map((l) => l.orderId));
}

const etapas: [string, string[]][] = [
  ["Pedido recebido", ["received", "confirmed", "preparing", "ready", "awaiting_courier", "picked_up", "in_transit", "delivered"]],
  ["Pedido confirmado pela loja", ["confirmed", "preparing", "ready", "awaiting_courier", "picked_up", "in_transit", "delivered"]],
  ["Em preparo", ["preparing", "ready", "awaiting_courier", "picked_up", "in_transit", "delivered"]],
  ["Saiu para entrega", ["picked_up", "in_transit", "delivered"]],
  ["Entregue", ["delivered"]],
];

export async function acompanhamento(cliente: ContextoCliente, pedidoId: string) {
  return withRls({ scope: "anonymous", userId: cliente.userId }, async (tx) => {
    const [pedido] = await tx
      .select({ id: orders.id, codigo: orders.publicNumber, status: orders.status, previsao: orders.estimatedDeliveryMinutes, criadoEm: orders.createdAt })
      .from(orders)
      .where(and(eq(orders.id, pedidoId), eq(orders.customerUserId, cliente.userId)))
      .limit(1);
    if (!pedido) throw new NotFoundError("Pedido não encontrado.");

    const motoboy = await tx.execute<{ courier_name: string; courier_phone: string }>(sql`SELECT * FROM app_customer_order_courier(${pedido.id})`);
    const [aviso] = await tx
      .select({ body: notifications.body })
      .from(notifications)
      .where(and(eq(notifications.orderId, pedido.id), eq(notifications.recipientUserId, cliente.userId), eq(notifications.title, "Código de confirmação da entrega")))
      .orderBy(desc(notifications.createdAt))
      .limit(1);
    const codigoEntrega = ["picked_up", "in_transit"].includes(pedido.status)
      ? /código de entrega é (\d{5})/.exec(aviso?.body ?? "")?.[1] ?? null
      : null;

    const minutosPassados = Math.floor((Date.now() - pedido.criadoEm.getTime()) / 60_000);
    const previsaoMin = pedido.previsao == null || ["delivered", "cancelled"].includes(pedido.status)
      ? null : Math.max(0, pedido.previsao - minutosPassados);
    const c = motoboy.rows[0];
    return {
      pedidoId: pedido.id,
      codigo: pedido.codigo,
      status: paraStatusPedido(pedido.status),
      previsaoMin,
      codigoEntrega,
      etapas: pedido.status === "cancelled"
        ? [{ rotulo: "Pedido cancelado", concluida: true }]
        : etapas.map(([rotulo, estados]) => ({ rotulo, concluida: estados.includes(pedido.status) })),
      entregador: c ? { nome: c.courier_name, telefone: c.courier_phone, fotoUrl: null } : null,
    };
  });
}

export async function refazer(cliente: ContextoCliente, pedidoId: string) {
  const itens = await withRls({ scope: "anonymous", userId: cliente.userId }, async (tx) => {
    const [pedido] = await tx.select({ id: orders.id, lojaId: orders.storeId }).from(orders)
      .where(and(eq(orders.id, pedidoId), eq(orders.customerUserId, cliente.userId))).limit(1);
    if (!pedido) throw new NotFoundError("Pedido não encontrado.");
    const linhas = await tx.select({ produtoId: orderItems.productId, quantidade: orderItems.quantity })
      .from(orderItems).where(eq(orderItems.orderId, pedido.id));
    return linhas.map((l) => ({ ...l, lojaId: pedido.lojaId }));
  });
  if (!itens.length) return [];
  const atuais = await db
    .select({ id: products.id, nome: products.name, preco: products.price, icone: categories.slug })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(and(inArray(products.id, itens.map((i) => i.produtoId)), eq(products.isAvailable, true)));
  const mapa = new Map(atuais.map((p) => [p.id, p]));
  const disponiveis = itens.filter((i) => mapa.has(i.produtoId));
  if (!disponiveis.length) throw new ConflictError("Os produtos deste pedido não estão mais disponíveis.");
  return disponiveis.map((i) => {
    const p = mapa.get(i.produtoId)!;
    return { produtoId: p.id, lojaId: i.lojaId, nome: p.nome, preco: numero(p.preco), quantidade: i.quantidade, icone: p.icone, nota: null };
  });
}

export async function listarCartoes() {
  return [];
}

export function cartaoIndisponivel(): never {
  throw new NaoConfigurado("Pagamento com cartão ainda não está disponível: nenhum gateway de pagamento foi configurado.");
}


export async function avaliacoesRestaurante(id: string) {
  await lojaPublicaPorId(id);
  const linhas = await db.select().from(storeReviews).where(eq(storeReviews.storeId, id)).orderBy(desc(storeReviews.createdAt)).limit(100);
  return linhas.map((a) => ({
    id: a.id, clienteNome: a.customerName.split(" ")[0] ?? a.customerName, nota: a.rating, comentario: a.comment,
    criadoEm: a.createdAt.toISOString(), itens: a.itemsSummary, resposta: a.reply,
  }));
}

export const avaliacaoSchema = z.object({
  nota: z.number().int().min(1, "Dê uma nota de 1 a 5.").max(5),
  comentario: z.string().trim().max(1000).default(""),
});

export async function avaliarPedido(cliente: ContextoCliente, pedidoId: string, d: z.infer<typeof avaliacaoSchema>) {
  await withRls({ scope: "anonymous", userId: cliente.userId }, async (tx) => {
    const [pedido] = await tx.select({ id: orders.id, tenantId: orders.tenantId, storeId: orders.storeId, status: orders.status })
      .from(orders).where(and(eq(orders.id, pedidoId), eq(orders.customerUserId, cliente.userId))).limit(1);
    if (!pedido) throw new NotFoundError("Pedido não encontrado.");
    if (pedido.status !== "delivered") throw new ConflictError("Só é possível avaliar pedidos entregues.");
    const itens = await tx.select({ nome: orderItems.productName, quantidade: orderItems.quantity }).from(orderItems).where(eq(orderItems.orderId, pedido.id));
    const inseridos = await tx.insert(storeReviews).values({
      tenantId: pedido.tenantId, storeId: pedido.storeId, orderId: pedido.id, customerUserId: cliente.userId,
      customerName: cliente.name, itemsSummary: itens.map((i) => `${i.quantidade}x ${i.nome}`).join(", ").slice(0, 500),
      rating: d.nota, comment: d.comentario,
    }).onConflictDoNothing().returning({ id: storeReviews.id });
    if (!inseridos.length) throw new ConflictError("Este pedido já foi avaliado.");
  });
}

export async function mensagensChat(cliente: ContextoCliente, pedidoId: string) {
  return withRls({ scope: "anonymous", userId: cliente.userId }, async (tx) => {
    const [pedido] = await tx.select({ id: orders.id }).from(orders)
      .where(and(eq(orders.id, pedidoId), eq(orders.customerUserId, cliente.userId))).limit(1);
    if (!pedido) throw new NotFoundError("Pedido não encontrado.");
    const linhas = await tx.select().from(orderMessages).where(eq(orderMessages.orderId, pedido.id)).orderBy(orderMessages.createdAt).limit(500);
    return linhas.map(paraMensagem);
  });
}

export function paraMensagem(m: typeof orderMessages.$inferSelect) {
  return { id: m.id, texto: m.body, de: m.sender === "customer" ? "cliente" : "entregador", criadoEm: m.createdAt.toISOString() };
}

export const mensagemSchema = z.object({ texto: z.string().trim().min(1, "Escreva uma mensagem.").max(300) });

export async function enviarMensagem(cliente: ContextoCliente, pedidoId: string, texto: string) {
  return withRls({ scope: "anonymous", userId: cliente.userId }, async (tx) => {
    const [pedido] = await tx.select({ id: orders.id, status: orders.status }).from(orders)
      .where(and(eq(orders.id, pedidoId), eq(orders.customerUserId, cliente.userId))).limit(1);
    if (!pedido) throw new NotFoundError("Pedido não encontrado.");
    if (!["awaiting_courier", "picked_up", "in_transit"].includes(pedido.status)) {
      throw new ConflictError("O chat fica disponível enquanto o pedido está com o entregador.");
    }
    const [m] = await tx.insert(orderMessages).values({ orderId: pedido.id, senderUserId: cliente.userId, sender: "customer", body: texto }).returning();
    return paraMensagem(m!);
  });
}

const tiposCupom = { percentage: "percentual", fixed_amount: "valor_fixo", free_delivery: "frete_gratis" } as const;

export const validarCupomSchema = z.object({
  codigo: z.string().trim().toUpperCase().min(3, "Informe o cupom.").max(30),
  lojaId: z.uuid(),
  subtotal: z.number().min(0),
});

export async function validarCupom(d: z.infer<typeof validarCupomSchema>) {
  const loja = await lojaPublicaPorId(d.lojaId);
  const [c] = await db.select().from(storeCoupons).where(and(eq(storeCoupons.storeId, loja.id), eq(storeCoupons.code, d.codigo))).limit(1);
  if (!c) throw new NotFoundError("Cupom inválido ou expirado.");
  if (d.subtotal < numero(c.minimumOrderAmount)) {
    throw new ConflictError(`Este cupom vale para pedidos a partir de R$ ${numero(c.minimumOrderAmount).toFixed(2).replace(".", ",")}.`);
  }
  const desconto = c.type === "percentage" ? Math.round(d.subtotal * numero(c.value)) / 100
    : c.type === "fixed_amount" ? Math.min(d.subtotal, numero(c.value)) : 0;
  return { desconto, freteGratis: c.type === "free_delivery" };
}

export async function meusCupons(cliente: ContextoCliente) {
  const lojasCompradas = await withRls({ scope: "anonymous", userId: cliente.userId }, (tx) =>
    tx.selectDistinct({ id: orders.storeId }).from(orders).where(eq(orders.customerUserId, cliente.userId)));
  if (!lojasCompradas.length) return [];
  const cupons = await db.select({ cupom: storeCoupons, loja: stores.name }).from(storeCoupons)
    .innerJoin(stores, eq(stores.id, storeCoupons.storeId))
    .where(inArray(storeCoupons.storeId, lojasCompradas.map((l) => l.id)))
    .orderBy(storeCoupons.validUntil).limit(50);
  return cupons.map(({ cupom: c, loja }) => ({
    id: c.id, codigo: c.code, titulo: loja,
    descricao: c.type === "percentage" ? `${numero(c.value)}% de desconto`
      : c.type === "fixed_amount" ? `R$ ${numero(c.value).toFixed(2).replace(".", ",")} de desconto` : "Entrega grátis",
    validoAte: c.validUntil.toISOString(), tipo: tiposCupom[c.type], valor: numero(c.value),
  }));
}

export function indicacaoIndisponivel(): never {
  throw new NaoConfigurado("O programa de indicação ainda não foi configurado.");
}
