import { ArrowLeft, Bike, ChefHat, ShieldCheck, ShoppingBag, Wind, type LucideIcon } from 'lucide-react';
import { Tile } from './ui';
import { ReactElement, useEffect, useState } from 'react';
import { APP_NAME, APP_TAGLINE } from './config';
import { Estado, Tela } from './cliente/estado';
import * as A from './cliente/Acesso';
import * as P from './cliente/Pedido';
import * as C from './cliente/Conta';
import LojistaApp from './lojista/LojistaApp';
import EntregadorApp from './entregador/EntregadorApp';
import AdminApp from './admin/AdminApp';
import { ItemCarrinho, EnderecoCliente, MetodoPagamento } from './types/dominio';
import { sair as sairApi } from './services/auth';
import { sessaoAtiva } from './lib/session';
import { verificarSessao } from './lib/api';

type Modo = 'inicio' | 'cliente' | 'lojista' | 'entregador' | 'admin';

const opcoes: { modo: Exclude<Modo, 'inicio'>; icone: LucideIcon; titulo: string; texto: string; cor: string }[] = [
  { modo: 'cliente', icone: ShoppingBag, titulo: 'App do Cliente', texto: 'Peça comida', cor: 'linear-gradient(135deg,#174B7A,#102D50)' },
  { modo: 'lojista', icone: ChefHat, titulo: 'Painel do Restaurante', texto: 'Gerencie seu negócio', cor: 'linear-gradient(135deg,#287BB8,#174B7A)' },
  { modo: 'entregador', icone: Bike, titulo: 'App do Entregador', texto: 'Faça entregas e ganhe', cor: 'linear-gradient(135deg,#102D50,#287BB8)' },
  { modo: 'admin', icone: ShieldCheck, titulo: 'Admin Master', texto: 'Gestão global da rede', cor: 'linear-gradient(135deg,#174B7A,#102D50)' },
];

function AppCliente({ aoSair }: { aoSair: () => void }) {
  const [tela, setTela] = useState<Tela>(sessaoAtiva('cliente') ? 'inicio' : 'splash');
  const [carrinho, setCarrinho] = useState<ItemCarrinho[]>([]);
  const [lojaId, setLojaId] = useState<string | null>(null);
  const [endereco, setEndereco] = useState<EnderecoCliente | null>(null);
  const [cupom, setCupom] = useState<Estado['cupom']>(null);
  const [metodo, setMetodo] = useState<MetodoPagamento>('pix');
  const [cartaoId, setCartaoId] = useState<string | null>(null);
  const [pedidoId, setPedidoId] = useState<string | null>(null);
  const [telefoneCadastro, setTelefoneCadastro] = useState('');
  const [emailRecuperacao, setEmailRecuperacao] = useState('');

  const e: Estado = {
    tela, ir: t => { setTela(t); window.scrollTo(0, 0); }, carrinho, setCarrinho, lojaId, abrirLoja: setLojaId, endereco, setEndereco, cupom, setCupom,
    metodo, setMetodo, cartaoId, setCartaoId, pedidoId, setPedidoId, telefoneCadastro, setTelefoneCadastro, emailRecuperacao, setEmailRecuperacao,
    sair: async () => { await sairApi('cliente'); setCarrinho([]); setEndereco(null); setTela('entrar'); },
  };
  useEffect(() => {
    let ativo = true;
    verificarSessao('cliente')
      .then((autenticado) => {
        if (ativo) setTela(autenticado ? 'inicio' : 'splash');
      })
      .catch((error: unknown) => {
        console.error('Não foi possível verificar a sessão do cliente na API.', error);
      });
    const f = () => setTela('entrar');
    window.addEventListener('hh:sessao-expirada', f);
    return () => {
      ativo = false;
      window.removeEventListener('hh:sessao-expirada', f);
    };
  }, []);

  const telas: Record<Tela, ReactElement> = {
    splash: <A.Splash {...e} />, onboarding: <A.Onboarding {...e} />, entrar: <A.Entrar {...e} />, cadastro: <A.Cadastro {...e} />, telefone: <A.Telefone {...e} />,
    'verificar-telefone': <A.VerificarTelefone {...e} />, 'esqueci-senha': <A.EsqueciSenha {...e} />, 'verifique-email': <A.VerifiqueEmail {...e} />,
    localizacao: <P.Localizacao {...e} />, endereco: <P.Endereco {...e} />, inicio: <P.Inicio {...e} />, busca: <P.Busca {...e} />, restaurante: <P.Restaurante {...e} />,
    carrinho: <P.Carrinho {...e} />, pagamento: <P.Pagamento {...e} />, cartao: <P.NovoCartao {...e} />,
    acompanhar: <C.Acompanhar {...e} />, chat: <C.Chat {...e} />, perfil: <C.Perfil {...e} />, pedidos: <C.Pedidos {...e} />, avaliar: <C.Avaliar {...e} />, indicar: <C.Indicar {...e} />, cupons: <C.Cupons {...e} />,
  };
  return (
    <div className="w-full flex flex-col items-center">
      <button onClick={aoSair} className="fixed top-3 right-3 z-[9999] bg-white/90 backdrop-blur text-gray-700 text-xs font-semibold px-3 py-2 rounded-full shadow-lg border border-gray-200"><ArrowLeft className="ico" aria-hidden /> Início</button>
      <div className="phone-container">{telas[tela]}</div>
    </div>
  );
}

export default function App() {
  const [modo, setModo] = useState<Modo>('inicio');
  const voltar = () => setModo('inicio');

  if (modo === 'cliente') return <AppCliente aoSair={voltar} />;
  if (modo === 'lojista') return <LojistaApp aoSair={voltar} />;
  if (modo === 'admin') return <AdminApp aoSair={voltar} />;
  if (modo === 'entregador') return <div className="w-full flex flex-col items-center"><div className="phone-container"><EntregadorApp aoSair={voltar} /></div></div>;

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-6 py-10 fade-in">
      <div className="w-full max-w-md flex flex-col items-center gap-8">
        <div className="flex flex-col items-center gap-2">
          <Tile icone={Wind} tom="escuro" tamanho={88} className="rounded-[28px] shadow-[0_20px_40px_-18px_rgba(16,45,80,0.8)]" />
          <h1 className="text-3xl font-black tracking-widest" style={{ color: '#287BB8' }}>{APP_NAME.toUpperCase()}</h1>
          <p className="text-gray-400 text-xs tracking-widest">{APP_TAGLINE.toUpperCase()}</p>
        </div>
        <p className="text-gray-500 text-sm">Escolha como deseja acessar a plataforma</p>
        <div className="w-full flex flex-col gap-3">
          {opcoes.map(o => (
            <button key={o.modo} onClick={() => setModo(o.modo)} className="w-full py-4 px-5 rounded-2xl font-bold text-white flex items-center gap-4 shadow-md hover:brightness-105 transition" style={{ background: o.cor }}>
              <span className="w-12 h-12 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center"><o.icone size={24} strokeWidth={1.75} aria-hidden /></span><span className="text-left"><span className="block">{o.titulo}</span><span className="block text-xs font-normal opacity-80">{o.texto}</span></span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
