import { BadgeCheck, Bike, CreditCard, IdCard, Package, Signal } from 'lucide-react';
import { Tile, type Icone } from '../../ui';
import { useEffect } from 'react';
import { Ctx } from '../ctx';
import { APP_NAME } from '../../config';
import { API_CONFIGURADA } from '../../config';
import { entrar } from '../../services/auth';
import { useFormulario } from '../../lib/useFormulario';
import { v } from '../../lib/validators';
import { AlertaErro, AvisoSemApi, Botao, Campo, CampoSenha } from '../../ui';
import { CabecalhoCadastro } from '../componentes';

export function Splash({ ir, jaLogado }: Ctx & { jaLogado: boolean }) {
  useEffect(() => { const t = setTimeout(() => ir(jaLogado ? 'home' : 'boas-vindas'), 1800); return () => clearTimeout(t); }, [ir, jaLogado]);
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-white fade-in">
      <Tile icone={Bike} tom="escuro" tamanho={88} className="rounded-[28px] shadow-[0_20px_40px_-18px_rgba(16,45,80,0.8)]" />
      <h1 className="text-3xl font-black tracking-widest mt-5" style={{ color: '#287BB8' }}>{APP_NAME.toUpperCase()}</h1>
      <p className="text-xs text-gray-400 tracking-widest mt-1">PARA ENTREGADORES</p>
      <div className="absolute bottom-16 flex gap-2">{[0, 0.2, 0.4].map(d => <div key={d} className="w-2 h-2 rounded-full bg-red-400 animate-bounce" style={{ animationDelay: `${d}s` }} />)}</div>
    </div>
  );
}

const requisitos: [Icone, string][] = [
  [BadgeCheck, 'Mais de 18 anos'], [Signal, 'Plano de dados'], [Bike, 'Veículo de entrega'], [Package, 'Bag ou baú de entrega'], [CreditCard, 'Conta bancária no seu CPF'], [IdCard, 'RG (bike) ou CNH válida'],
];

export function BoasVindas({ ir }: Ctx) {
  return (
    <div className="flex flex-col min-h-screen bg-white fade-in">
      <div className="px-6 pt-14 pb-6 flex flex-col items-center text-center">
        <Tile icone={Bike} tom="escuro" tamanho={88} className="rounded-[28px] shadow-[0_20px_40px_-18px_rgba(16,45,80,0.8)]" />
        <h1 className="text-2xl font-bold text-gray-800 mt-4">Entregue com o <span className="text-red-500">{APP_NAME}</span></h1>
        <p className="text-sm text-gray-500 mt-1">Ganhe por entrega, no seu horário.</p>
      </div>
      <div className="px-6 flex-1">
        <h2 className="font-bold text-gray-800 text-sm mb-3">O que você precisa para se cadastrar</h2>
        <div className="grid grid-cols-2 gap-3">{requisitos.map(([i, r]) => <div key={r} className="flex items-center gap-3 bg-gray-50 border border-gray-100 rounded-xl p-3"><Tile icone={i} tamanho={38} /><span className="text-xs font-medium text-gray-700 leading-tight">{r}</span></div>)}</div>
      </div>
      <div className="px-6 pb-10 pt-6 flex flex-col gap-3">
        <Botao bloco onClick={() => ir('cadastro-dados')}>CADASTRAR</Botao>
        <Botao bloco variante="contorno" onClick={() => ir('login')}>ENTRAR</Botao>
      </div>
    </div>
  );
}

export function Login({ ir, aoEntrar }: Ctx) {
  const f = useFormulario({ login: '', senha: '' }, { login: [v.email()], senha: [v.obrigatorio('Informe a senha')] });
  const submeter = async () => { if (await f.enviar(async d => { await entrar('entregador', { login: d.login.trim(), senha: d.senha }); })) aoEntrar(); };
  return (
    <form noValidate onSubmit={e => { e.preventDefault(); void submeter(); }} className="flex flex-col min-h-screen bg-white fade-in">
      <CabecalhoCadastro aoVoltar={() => ir('boas-vindas')} titulo="Entrar" />
      <div className="px-6 pt-4 flex-1 flex flex-col gap-4">
        <div className="mb-2"><h1 className="text-2xl font-bold text-gray-800">Que bom te ver <span className="text-red-500">de novo,</span></h1><h1 className="text-2xl font-bold text-gray-800">bora entregar?</h1></div>
        {!API_CONFIGURADA && <AvisoSemApi />}
        <Campo rotulo="E-mail" type="email" autoComplete="username" value={f.valores.login} onChange={x => f.definir('login', x)} erro={f.erros.login} placeholder="voce@email.com" />
        <CampoSenha rotulo="Senha" autoComplete="current-password" value={f.valores.senha} onChange={x => f.definir('senha', x)} erro={f.erros.senha} placeholder="Sua senha" />
        <AlertaErro mensagem={f.erroGeral} />
        <Botao type="submit" bloco carregando={f.enviando}>ENTRAR</Botao>
      </div>
      <p className="px-6 pb-10 text-center text-sm text-gray-500">Ainda não tem conta? <button type="button" className="text-red-500 font-semibold" onClick={() => ir('cadastro-dados')}>Cadastre-se</button></p>
    </form>
  );
}
