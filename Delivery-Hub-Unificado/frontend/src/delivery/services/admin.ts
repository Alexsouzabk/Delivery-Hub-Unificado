import { api } from '../lib/api';
import { ConfigComissoes, LojaAdmin, MetricasAdmin, NovaLojaAdmin, ResumoRepasses } from '../types/admin';

const op = { perfil: 'admin' as const };
type Sinal = AbortSignal | undefined;

export const metricas = (s?: Sinal) => api.get<MetricasAdmin>('/admin/metricas', { ...op, sinal: s });
export const listarLojas = (s?: Sinal) => api.get<LojaAdmin[]>('/admin/lojas', { ...op, sinal: s });
export const criarLoja = (l: NovaLojaAdmin) => api.post<LojaAdmin>('/admin/lojas', l, op);
export const alterarStatusLoja = (id: string, status: LojaAdmin['status']) => api.patch<LojaAdmin>(`/admin/lojas/${id}/status`, { status }, op);
export const atualizarComissaoLoja = (id: string, comissaoPercentual: number) => api.patch<LojaAdmin>(`/admin/lojas/${id}/comissao`, { comissaoPercentual }, op);
export const obterComissoes = (s?: Sinal) => api.get<ConfigComissoes>('/admin/comissoes', { ...op, sinal: s });
export const salvarComissoes = (c: ConfigComissoes) => api.put<ConfigComissoes>('/admin/comissoes', c, op);
export const repasses = (s?: Sinal) => api.get<ResumoRepasses>('/admin/repasses', { ...op, sinal: s });
