import { api, qs } from '../lib/api';
import {
  Acompanhamento, CartaoSalvo, CupomCliente, EnderecoCliente, ItemCarrinho, MensagemChat, MetodoPagamento,
  Produto, Categoria, PerfilCliente, ResumoPedidoCliente, RestauranteResumo, Loja, Avaliacao, Endereco,
} from '../types/dominio';

const op = { perfil: 'cliente' as const };

export const perfilCliente = (s?: AbortSignal) => api.get<PerfilCliente>('/cliente/perfil', { ...op, sinal: s });

export const listarRestaurantes = (f: { busca?: string; filtro?: string }, s?: AbortSignal) =>
  api.get<RestauranteResumo[]>(`/restaurantes${qs(f)}`, { ...op, sinal: s });
export const obterRestaurante = (id: string, s?: AbortSignal) => api.get<Loja>(`/restaurantes/${id}`, { ...op, sinal: s });
export const cardapioRestaurante = (id: string, s?: AbortSignal) =>
  api.get<{ categorias: Categoria[]; produtos: Produto[] }>(`/restaurantes/${id}/cardapio`, { ...op, sinal: s });
export const avaliacoesRestaurante = (id: string, s?: AbortSignal) => api.get<Avaliacao[]>(`/restaurantes/${id}/avaliacoes`, { ...op, sinal: s });
export const produtosEmDestaque = (s?: AbortSignal) => api.get<(Produto & { lojaId: string; lojaNome: string })[]>('/produtos/destaques', { ...op, sinal: s });
export const categoriasCulinaria = (s?: AbortSignal) => api.get<{ id: string; nome: string; icone: string }[]>('/culinarias', { ...op, sinal: s });

export const buscarCep = (cep: string) => api.get<Partial<Endereco>>(`/cep/${cep.replace(/\D/g, '')}`, op);
export const listarEnderecos = (s?: AbortSignal) => api.get<EnderecoCliente[]>('/cliente/enderecos', { ...op, sinal: s });
export const salvarEndereco = (e: Omit<EnderecoCliente, 'id'>) => api.post<EnderecoCliente>('/cliente/enderecos', e, op);

export const listarCartoes = (s?: AbortSignal) => api.get<CartaoSalvo[]>('/cliente/cartoes', { ...op, sinal: s });
/**
 * IMPORTANTE (PCI): em produção, tokenize o cartão no SDK do gateway (Pagar.me, Stripe, Mercado Pago…)
 * e envie apenas o token. O endpoint abaixo recebe esse token, não o número do cartão.
 */
/** Troque a implementação pelo SDK do seu gateway (Pagar.me, Stripe, Mercado Pago…) para que o número nunca passe pelo seu servidor. */
export const tokenizarCartao = (d: { numero: string; validade: string; cvv: string; titular: string }) =>
  api.post<{ token: string }>('/cliente/cartoes/tokenizar', d, op).then(r => r.token);
export const salvarCartao = (d: { token: string; titular: string }) => api.post<CartaoSalvo>('/cliente/cartoes', d, op);

export const validarCupom = (d: { codigo: string; lojaId: string; subtotal: number }) =>
  api.post<{ desconto: number; freteGratis: boolean }>('/cupons/validar', d, op);
export const meusCupons = (s?: AbortSignal) => api.get<CupomCliente[]>('/cliente/cupons', { ...op, sinal: s });

export const criarPedido = (d: {
  lojaId: string; itens: Pick<ItemCarrinho, 'produtoId' | 'quantidade'>[]; enderecoId: string;
  metodoPagamento: MetodoPagamento; cartaoId?: string; cupom?: string; observacoes?: string;
}) => api.post<{ pedidoId: string; codigo: string; total: number; pix?: { copiaECola: string; expiraEm: string } }>('/pedidos', d, op);

export const meusPedidos = (s?: AbortSignal) => api.get<ResumoPedidoCliente[]>('/cliente/pedidos', { ...op, sinal: s });
export const acompanharPedido = (id: string, s?: AbortSignal) => api.get<Acompanhamento>(`/pedidos/${id}/acompanhamento`, { ...op, sinal: s });
export const mensagensChat = (id: string, s?: AbortSignal) => api.get<MensagemChat[]>(`/pedidos/${id}/chat`, { ...op, sinal: s });
export const enviarMensagemChat = (id: string, texto: string) => api.post<MensagemChat>(`/pedidos/${id}/chat`, { texto }, op);
export const avaliarPedido = (id: string, d: { nota: number; comentario: string }) => api.post<void>(`/pedidos/${id}/avaliacao`, d, op);
export const refazerPedido = (id: string) => api.get<ItemCarrinho[]>(`/pedidos/${id}/refazer`, op);
export const linkIndicacao = (s?: AbortSignal) => api.get<{ link: string; beneficio: string }>('/cliente/indicacao', { ...op, sinal: s });
