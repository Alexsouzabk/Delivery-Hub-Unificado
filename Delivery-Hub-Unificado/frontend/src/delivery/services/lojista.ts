import { api, qs } from '../lib/api';
import { Avaliacao, Categoria, Cupom, Desempenho, Loja, Pedido, Produto, ResumoFinanceiro, StatusPedido } from '../types/dominio';

const op = { perfil: 'lojista' as const };
type Sinal = AbortSignal | undefined;

export const obterLoja = (s?: Sinal) => api.get<Loja>('/lojista/loja', { ...op, sinal: s });
export const atualizarLoja = (l: Omit<Loja, 'id' | 'nota' | 'totalAvaliacoes'>) => api.put<Loja>('/lojista/loja', l, op);
export const alterarStatusLoja = (d: { aberta?: boolean; aceitandoPedidos?: boolean }) => api.patch<Loja>('/lojista/loja/status', d, op);

export const listarPedidos = (f: { status?: string; busca?: string }, s?: Sinal) =>
  api.get<Pedido[]>(`/lojista/pedidos${qs(f)}`, { ...op, sinal: s });
export const alterarStatusPedido = (id: string, status: StatusPedido, motivo?: string) =>
  api.patch<Pedido>(`/lojista/pedidos/${id}/status`, { status, motivo }, op);

export const listarProdutos = (s?: Sinal) => api.get<Produto[]>('/lojista/produtos', { ...op, sinal: s });
export const criarProduto = (p: Omit<Produto, 'id' | 'nota' | 'totalVendas'>) => api.post<Produto>('/lojista/produtos', p, op);
export const atualizarProduto = (id: string, p: Partial<Omit<Produto, 'id'>>) => api.patch<Produto>(`/lojista/produtos/${id}`, p, op);
export const excluirProduto = (id: string) => api.del<void>(`/lojista/produtos/${id}`, op);

export const listarCategorias = (s?: Sinal) => api.get<Categoria[]>('/lojista/categorias', { ...op, sinal: s });
export const criarCategoria = (c: Pick<Categoria, 'nome' | 'icone'>) => api.post<Categoria>('/lojista/categorias', c, op);
export const atualizarCategoria = (id: string, c: Pick<Categoria, 'nome' | 'icone'>) => api.put<Categoria>(`/lojista/categorias/${id}`, c, op);
export const excluirCategoria = (id: string) => api.del<void>(`/lojista/categorias/${id}`, op);

export const listarCupons = (s?: Sinal) => api.get<Cupom[]>('/lojista/cupons', { ...op, sinal: s });
export const criarCupom = (c: Omit<Cupom, 'id' | 'usos'>) => api.post<Cupom>('/lojista/cupons', c, op);
export const atualizarCupom = (id: string, c: Partial<Omit<Cupom, 'id' | 'usos'>>) => api.patch<Cupom>(`/lojista/cupons/${id}`, c, op);
export const excluirCupom = (id: string) => api.del<void>(`/lojista/cupons/${id}`, op);

export const listarAvaliacoes = (s?: Sinal) => api.get<Avaliacao[]>('/lojista/avaliacoes', { ...op, sinal: s });
export const responderAvaliacao = (id: string, resposta: string) => api.post<Avaliacao>(`/lojista/avaliacoes/${id}/resposta`, { resposta }, op);

export const obterFinanceiro = (f: { inicio?: string; fim?: string }, s?: Sinal) =>
  api.get<ResumoFinanceiro>(`/lojista/financeiro${qs(f)}`, { ...op, sinal: s });
export const exportarLancamentosUrl = (f: { inicio?: string; fim?: string }) => `/lojista/financeiro/lancamentos.csv${qs(f)}`;
export const obterDesempenho = (f: { periodo: '7d' | '30d' | 'mes' }, s?: Sinal) =>
  api.get<Desempenho>(`/lojista/desempenho${qs(f)}`, { ...op, sinal: s });
