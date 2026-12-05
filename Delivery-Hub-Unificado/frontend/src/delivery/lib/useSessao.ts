import { useCallback, useEffect, useState } from 'react';
import { EVENTO_SESSAO_EXPIRADA, Perfil, sessaoAtiva, marcarSessaoAtiva, limparSessao } from './session';
import { verificarSessao } from './api';
import { sair as sairApi } from '../services/auth';

/** Estado de login de um perfil. Volta ao login sozinho quando a API devolve 401. */
export function useSessao(perfil: Perfil) {
  const [logado, setLogado] = useState(() => sessaoAtiva(perfil));

  useEffect(() => {
    let ativo = true;
    verificarSessao(perfil)
      .then((autenticado) => {
        if (!ativo) return;
        if (autenticado) marcarSessaoAtiva(perfil);
        else limparSessao(perfil);
        setLogado(autenticado);
      })
      .catch((error: unknown) => {
        console.error('Não foi possível verificar a sessão na API.', error);
        if (ativo) {
          limparSessao(perfil);
          setLogado(false);
        }
      });
    const aoExpirar = (e: Event) => { if ((e as CustomEvent).detail === perfil) setLogado(false); };
    window.addEventListener(EVENTO_SESSAO_EXPIRADA, aoExpirar);
    return () => {
      ativo = false;
      window.removeEventListener(EVENTO_SESSAO_EXPIRADA, aoExpirar);
    };
  }, [perfil]);

  const aoEntrar = useCallback(() => { marcarSessaoAtiva(perfil); setLogado(true); }, [perfil]);
  const sair = useCallback(async () => { await sairApi(perfil); setLogado(false); }, [perfil]);
  return { logado, aoEntrar, sair };
}
