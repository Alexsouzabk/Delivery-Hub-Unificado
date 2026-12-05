import { ReactElement, useCallback, useEffect, useState } from 'react';
import { Ctx, cadastroVazio } from './ctx';
import { CadastroEntregador, Entrega, EntregadorScreen, PerfilEntregador } from '../types/entregador';
import { useSessao } from '../lib/useSessao';
import { API_CONFIGURADA } from '../config';
import { entregaAtual, obterPerfil } from '../services/entregador';
import { BoasVindas, Login, Splash } from './telas/Entrada';
import * as C from './telas/Cadastro';
import * as O from './telas/Operacao';

const protegidas: EntregadorScreen[] = ['home', 'corridas', 'entrega-ativa', 'historico', 'ganhos', 'perfil', 'reenviar-docs', 'cadastro-analise'];

export default function EntregadorApp({ aoSair }: { aoSair: () => void }) {
  const sessao = useSessao('entregador');
  const [tela, setTela] = useState<EntregadorScreen>('splash');
  const [cadastro, setCadastro] = useState<CadastroEntregador>(cadastroVazio);
  const [perfil, setPerfil] = useState<PerfilEntregador | null>(null);
  const [entregaAtiva, setEntregaAtiva] = useState<Entrega | null>(null);
  const [tick, setTick] = useState(0);

  const ir = useCallback((t: EntregadorScreen) => { setTela(t); window.scrollTo(0, 0); }, []);

  useEffect(() => {
    if (!sessao.logado || !API_CONFIGURADA) { setPerfil(null); setEntregaAtiva(null); return; }
    const ctrl = new AbortController();
    obterPerfil(ctrl.signal).then(setPerfil).catch(() => {});
    entregaAtual(ctrl.signal).then(setEntregaAtiva).catch(() => {});
    return () => ctrl.abort();
  }, [sessao.logado, tick]);

  // Sessão expirada: volta para a entrada
  useEffect(() => { if (!sessao.logado && protegidas.includes(tela)) { setPerfil(null); setTela('boas-vindas'); } }, [sessao.logado, tela]);

  const aoEntrar = useCallback(() => {
    sessao.aoEntrar(); setTick(t => t + 1);
    if (tela === 'login') ir('home');
  }, [sessao, tela, ir]);

  const ctx: Ctx = {
    ir, cadastro, atualizarCadastro: p => setCadastro(a => ({ ...a, ...p })), perfil, setPerfil, recarregarPerfil: () => setTick(t => t + 1),
    entregaAtiva, setEntregaAtiva, aoEntrar,
    sairDaConta: async () => { await sessao.sair(); setCadastro(cadastroVazio); setPerfil(null); ir('boas-vindas'); },
    aoSairDoApp: aoSair,
  };

  const mapa: Record<EntregadorScreen, ReactElement> = {
    splash: <Splash {...ctx} jaLogado={sessao.logado} />, 'boas-vindas': <BoasVindas {...ctx} />, login: <Login {...ctx} />,
    'cadastro-dados': <C.CadastroDados {...ctx} />, 'cadastro-sms': <C.CadastroSMS {...ctx} />, 'cadastro-senha': <C.CadastroSenha {...ctx} />,
    'cadastro-tipo': <C.CadastroTipo {...ctx} />, 'cadastro-regiao': <C.CadastroRegiao {...ctx} />, 'cadastro-veiculo': <C.CadastroVeiculo {...ctx} />,
    'cadastro-foto-doc': <C.CadastroFotoDoc {...ctx} />, 'cadastro-foto-rosto': <C.CadastroFotoRosto {...ctx} />, 'cadastro-banco': <C.CadastroBanco {...ctx} />,
    'cadastro-analise': <C.CadastroAnalise {...ctx} />, home: <O.Home {...ctx} />, corridas: <O.Corridas {...ctx} />, 'entrega-ativa': <O.EntregaAtiva {...ctx} />,
    historico: <O.Historico {...ctx} />, ganhos: <O.Ganhos {...ctx} />, perfil: <O.Perfil {...ctx} />, suporte: <O.Suporte {...ctx} />, 'reenviar-docs': <O.ReenviarDocs {...ctx} />,
  };
  return <div className="flex flex-col min-h-screen bg-white">{mapa[tela]}</div>;
}
