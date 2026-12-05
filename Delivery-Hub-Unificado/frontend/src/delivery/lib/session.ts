export type Perfil = 'cliente' | 'lojista' | 'entregador' | 'admin';

const sessoes: Partial<Record<Perfil, boolean>> = {};

for (const perfil of ['cliente', 'lojista', 'entregador', 'admin'] as const) {
  try { sessionStorage.removeItem(`hh_token_${perfil}`); } catch { /* armazenamento indisponível */ }
}

export const sessaoAtiva = (p: Perfil): boolean => !!sessoes[p];

export const marcarSessaoAtiva = (p: Perfil) => { sessoes[p] = true; };

export const limparSessao = (p: Perfil) => { delete sessoes[p]; };

/** Disparado quando a API responde 401, para o app voltar ao login. */
export const EVENTO_SESSAO_EXPIRADA = 'hh:sessao-expirada';
