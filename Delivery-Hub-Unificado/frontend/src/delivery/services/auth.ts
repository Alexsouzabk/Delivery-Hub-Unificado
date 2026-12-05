import { api } from '../lib/api';
import { Perfil, limparSessao, marcarSessaoAtiva } from '../lib/session';

/** A API valida as credenciais e mantém a sessão em cookie HttpOnly. */
export async function entrar(perfil: Perfil, credenciais: { login: string; senha: string }) {
  await api.post(`/auth/${perfil}/login`, credenciais);
  marcarSessaoAtiva(perfil);
}

export async function sair(perfil: Perfil) {
  try {
    await api.post('/auth/logout', { perfil }, { perfil });
  } finally {
    limparSessao(perfil);
  }
}

export const cadastrarCliente = async (d: { nome: string; email: string; senha: string }) => {
  await api.post('/auth/cliente/cadastro', d);
  marcarSessaoAtiva('cliente');
};

export const enviarCodigoSms = (telefone: string) =>
  api.post<{ reenviarEmSegundos: number }>('/auth/telefone/enviar-codigo', { telefone });

/** Devolve um token curto que autoriza o restante do cadastro. */
export const verificarCodigoSms = (telefone: string, codigo: string) =>
  api.post<{ tokenCadastro: string }>('/auth/telefone/verificar', { telefone, codigo });

export const recuperarSenha = (email: string) => api.post<void>('/auth/recuperar-senha', { email });
