import { api } from '../lib/api';
import { CadastroEntregador, Documento, Entrega, EntregaStatus, PerfilEntregador, ResumoGanhos, StatusEntregador } from '../types/entregador';

const op = { perfil: 'entregador' as const };
type Sinal = AbortSignal | undefined;

/** Cadastro: o token vem da verificação do SMS e autoriza cada etapa. */
export const enviarDocumento = (tokenCadastro: string, tipo: Documento, arquivo: File) => {
  const f = new FormData();
  f.append('tipo', tipo); f.append('arquivo', arquivo); f.append('token', tokenCadastro);
  return api.post<{ ok: true }>('/entregador/cadastro/documentos', f);
};
export const concluirCadastro = (d: Omit<CadastroEntregador, 'tokenCadastro'> & { tokenCadastro: string }) =>
  api.post<{ token: string }>('/entregador/cadastro', d);
export const regioesAtendidas = (s?: Sinal) => api.get<string[]>('/regioes', { sinal: s });
export const listarBancos = (s?: Sinal) => api.get<{ codigo: string; nome: string }[]>('/bancos', { sinal: s });

export const obterPerfil = (s?: Sinal) => api.get<PerfilEntregador>('/entregador/perfil', { ...op, sinal: s });
export const alterarStatus = (status: StatusEntregador) => api.patch<void>('/entregador/status', { status }, op);
export const atualizarVeiculo = (veiculo: string) => api.patch<void>('/entregador/veiculo', { veiculo }, op);

export const entregasDisponiveis = (s?: Sinal) => api.get<Entrega[]>('/entregador/entregas/disponiveis', { ...op, sinal: s });
export const entregaAtual = (s?: Sinal) => api.get<Entrega | null>('/entregador/entregas/atual', { ...op, sinal: s });
export const aceitarEntrega = (id: string) => api.post<Entrega>(`/entregador/entregas/${id}/aceitar`, {}, op);
export const avancarEntrega = (id: string, status: EntregaStatus) => api.patch<Entrega>(`/entregador/entregas/${id}/status`, { status }, op);
/** O cliente informa o código de confirmação ao entregador na porta. */
export const concluirEntrega = (id: string, codigoConfirmacao: string) =>
  api.post<Entrega>(`/entregador/entregas/${id}/concluir`, { codigoConfirmacao }, op);
export const cancelarEntrega = (id: string, motivo: string) => api.post<void>(`/entregador/entregas/${id}/cancelar`, { motivo }, op);
export const historicoEntregas = (s?: Sinal) => api.get<Entrega[]>('/entregador/entregas/historico', { ...op, sinal: s });

export const resumoGanhos = (s?: Sinal) => api.get<ResumoGanhos>('/entregador/ganhos', { ...op, sinal: s });
export const solicitarSaque = () => api.post<void>('/entregador/ganhos/saque', {}, op);
export const enviarSuporte = (d: { assunto: string; mensagem: string }) => api.post<void>('/entregador/suporte', d, op);
export const reenviarDocumento = (tipo: Documento, arquivo: File) => {
  const f = new FormData(); f.append('tipo', tipo); f.append('arquivo', arquivo);
  return api.post<void>('/entregador/documentos/reenviar', f, op);
};
