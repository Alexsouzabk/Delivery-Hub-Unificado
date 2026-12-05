import { API_CONFIGURADA, API_URL } from '../config';
import { EVENTO_SESSAO_EXPIRADA, Perfil, limparSessao } from './session';

export class ApiError extends Error {
  status: number;
  /** Erros por campo vindos da API (HTTP 422): { email: 'E-mail já cadastrado' } */
  campos: Record<string, string>;
  constructor(mensagem: string, status = 0, campos: Record<string, string> = {}) {
    super(mensagem);
    this.status = status;
    this.campos = campos;
  }
}

export const API_NAO_CONFIGURADA = 'API não configurada. Defina VITE_API_URL no arquivo .env.local.';

type Opcoes = { perfil?: Perfil; sinal?: AbortSignal };

async function requisitar<T>(metodo: string, caminho: string, corpo?: unknown, op: Opcoes = {}): Promise<T> {
  if (!API_CONFIGURADA) throw new ApiError(API_NAO_CONFIGURADA, 0);

  const headers: Record<string, string> = { Accept: 'application/json' };
  const ehForm = typeof FormData !== 'undefined' && corpo instanceof FormData;
  if (corpo !== undefined && !ehForm) headers['Content-Type'] = 'application/json';

  let resp: Response;
  try {
    resp = await fetch(`${API_URL}${caminho}`, {
      method: metodo,
      headers,
      body: corpo === undefined ? undefined : ehForm ? (corpo as FormData) : JSON.stringify(corpo),
      credentials: 'include',
      signal: op.sinal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError('Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.', 0);
  }

  const texto = await resp.text();
  let json: any = null;
  if (texto) { try { json = JSON.parse(texto); } catch { /* resposta não-JSON */ } }

  if (!resp.ok) {
    if (resp.status === 401 && op.perfil) {
      limparSessao(op.perfil);
      window.dispatchEvent(new CustomEvent(EVENTO_SESSAO_EXPIRADA, { detail: op.perfil }));
    }
    const padrao: Record<number, string> = {
      400: 'Requisição inválida.', 401: 'Sessão expirada. Entre novamente.', 403: 'Você não tem permissão para esta ação.',
      404: 'Registro não encontrado.', 409: 'Esta informação já está cadastrada.', 422: 'Verifique os campos informados.',
      429: 'Muitas tentativas. Aguarde um momento.',
    };
    throw new ApiError(
      json?.mensagem ?? json?.error ?? padrao[resp.status] ?? 'Erro inesperado no servidor. Tente novamente.',
      resp.status,
      json?.erros ?? {},
    );
  }
  return (json ?? (undefined as unknown)) as T;
}

export const api = {
  get: <T>(c: string, op?: Opcoes) => requisitar<T>('GET', c, undefined, op),
  post: <T>(c: string, corpo?: unknown, op?: Opcoes) => requisitar<T>('POST', c, corpo ?? {}, op),
  put: <T>(c: string, corpo?: unknown, op?: Opcoes) => requisitar<T>('PUT', c, corpo ?? {}, op),
  patch: <T>(c: string, corpo?: unknown, op?: Opcoes) => requisitar<T>('PATCH', c, corpo ?? {}, op),
  del: <T>(c: string, op?: Opcoes) => requisitar<T>('DELETE', c, undefined, op),
};

/** Baixa um arquivo autenticado (ex.: CSV) e dispara o download no navegador. */
export async function baixarArquivo(caminho: string, nomeArquivo: string, perfil: Perfil) {
  if (!API_CONFIGURADA) throw new ApiError(API_NAO_CONFIGURADA, 0);
  const resp = await fetch(`${API_URL}${caminho}`, { credentials: 'include' });
  if (!resp.ok) throw new ApiError('Não foi possível gerar o arquivo.', resp.status);
  const url = URL.createObjectURL(await resp.blob());
  const a = document.createElement('a'); a.href = url; a.download = nomeArquivo; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const verificarSessao = async (perfil: Perfil) => {
  const resposta = await api.get<{ autenticado: boolean }>(`/auth/${perfil}/sessao`, { perfil });
  return resposta.autenticado;
};

export const qs = (params: Record<string, string | number | boolean | undefined | null>) => {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, val]) => { if (val !== undefined && val !== null && val !== '') p.set(k, String(val)); });
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const mensagemDeErro = (e: unknown) => (e instanceof ApiError ? e.message : 'Ocorreu um erro inesperado.');
