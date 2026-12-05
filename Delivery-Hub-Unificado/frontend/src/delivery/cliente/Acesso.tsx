import { Check, ChefHat, Circle, MailCheck, MapPinned, ShoppingBag, Wind } from 'lucide-react';
import { Tile } from '../ui';
import { useEffect, useState } from 'react';
import { Estado } from './estado';
import { APP_NAME, APP_TAGLINE, API_CONFIGURADA } from '../config';
import { cadastrarCliente, enviarCodigoSms, entrar, recuperarSenha, verificarCodigoSms } from '../services/auth';
import { useFormulario } from '../lib/useFormulario';
import { requisitosSenha, v } from '../lib/validators';
import { mascaraTelefone, somenteDigitos } from '../lib/format';
import { AlertaErro, AvisoSemApi, Botao, Campo, CampoSenha, CabecalhoTela } from '../ui';

export function Splash({ ir }: Estado) {
  useEffect(() => { const t = setTimeout(() => ir('onboarding'), 2000); return () => clearTimeout(t); }, [ir]);
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-white fade-in">
      <Tile icone={Wind} tom="escuro" tamanho={88} className="rounded-[28px] shadow-[0_20px_40px_-18px_rgba(16,45,80,0.8)]" />
      <h1 className="text-3xl font-black tracking-widest mt-5" style={{ color: '#287BB8' }}>{APP_NAME.toUpperCase()}</h1>
      <p className="text-xs text-gray-400 tracking-widest mt-1">{APP_TAGLINE.toUpperCase()}</p>
      <div className="absolute bottom-16 flex gap-2">{[0, 0.2, 0.4].map(d => <div key={d} className="w-2 h-2 rounded-full bg-orange-400 animate-bounce" style={{ animationDelay: `${d}s` }} />)}</div>
    </div>
  );
}

const slides = [
  { icone: ShoppingBag, titulo: 'Todos os seus favoritos', texto: 'Peça suas comidas preferidas em um só lugar. Você faz o pedido, a gente cuida do resto.' },
  { icone: ChefHat, titulo: 'Peça de quem você confia', texto: 'Restaurantes da sua região, com cardápio e avaliações de quem já pediu.' },
  { icone: MapPinned, titulo: 'Entrega rápida e acompanhada', texto: 'Acompanhe seu pedido em tempo real até a sua porta.' },
];
export function Onboarding({ ir }: Estado) {
  const [i, setI] = useState(0); const s = slides[i];
  return (
    <div className="flex flex-col items-center justify-between min-h-screen bg-white px-6 py-12 fade-in">
      <div className="flex-1 flex flex-col items-center justify-center gap-6 w-full">
        <div className="w-44 h-44 rounded-[48px] bg-[#DCEEFF] text-[#102D50] flex items-center justify-center bounce-in shadow-[inset_0_0_0_10px_#EEF7FF]" key={i}><s.icone size={76} strokeWidth={1.25} aria-hidden /></div>
        <h2 className="text-2xl font-bold text-center text-gray-800">{s.titulo}</h2>
        <p className="text-center text-gray-500 text-sm leading-relaxed">{s.texto}</p>
        <div className="flex gap-2">{slides.map((_, k) => <button key={k} aria-label={`Slide ${k + 1}`} onClick={() => setI(k)} className={`h-2 rounded-full transition-all ${k === i ? 'w-6 bg-red-500' : 'w-2 bg-gray-300'}`} />)}</div>
      </div>
      <div className="w-full flex flex-col gap-3">
        <Botao bloco variante="destaque" onClick={() => (i < slides.length - 1 ? setI(i + 1) : ir('entrar'))}>{i < slides.length - 1 ? 'PRÓXIMO' : 'COMEÇAR'}</Botao>
        <button onClick={() => ir('entrar')} className="text-gray-500 py-2 font-medium">Pular</button>
      </div>
    </div>
  );
}

export function Entrar({ ir }: Estado) {
  const f = useFormulario({ login: '', senha: '' }, { login: [v.email()], senha: [v.obrigatorio('Informe a senha')] });
  const enviar = async () => { if (await f.enviar(async d => { await entrar('cliente', { login: d.login.trim(), senha: d.senha }); })) ir('inicio'); };
  return (
    <form noValidate onSubmit={e => { e.preventDefault(); void enviar(); }} className="flex flex-col min-h-screen bg-white px-6 py-10 fade-in">
      <div className="mb-8"><h1 className="text-2xl font-bold text-gray-800">Entre na conta e <span className="text-red-500">a gente</span></h1><h1 className="text-2xl font-bold text-gray-800">prepara seu pedido</h1>
        <p className="text-sm text-gray-500 mt-2">Ainda não tem conta? <button type="button" className="text-red-500" onClick={() => ir('cadastro')}>Cadastre-se aqui</button></p></div>
      <div className="flex flex-col gap-4 flex-1">
        {!API_CONFIGURADA && <AvisoSemApi />}
        <Campo rotulo="E-mail" type="email" autoComplete="username" value={f.valores.login} onChange={x => f.definir('login', x)} erro={f.erros.login} placeholder="voce@email.com" />
        <div><CampoSenha rotulo="Senha" autoComplete="current-password" value={f.valores.senha} onChange={x => f.definir('senha', x)} erro={f.erros.senha} />
          <button type="button" className="block ml-auto text-xs text-gray-500 mt-1" onClick={() => ir('esqueci-senha')}>Esqueci minha senha</button></div>
        <AlertaErro mensagem={f.erroGeral} />
        <Botao type="submit" bloco carregando={f.enviando}>ENTRAR</Botao>
      </div>
    </form>
  );
}

export function Cadastro({ ir, setTelefoneCadastro }: Estado) {
  const f = useFormulario({ nome: '', email: '', senha: '', termos: false as boolean }, { nome: [v.nomeCompleto()], email: [v.email()], senha: [v.senha()] });
  const [erroTermos, setErroTermos] = useState<string>();
  const enviar = async () => {
    if (!f.valores.termos) { setErroTermos('Aceite os termos para continuar'); return; }
    if (await f.enviar(async d => { await cadastrarCliente({ nome: d.nome.trim(), email: d.email.trim().toLowerCase(), senha: d.senha }); })) { setTelefoneCadastro(''); ir('telefone'); }
  };
  const reqs = requisitosSenha(f.valores.senha);
  return (
    <form noValidate onSubmit={e => { e.preventDefault(); void enviar(); }} className="flex flex-col min-h-screen bg-white px-6 py-10 fade-in">
      <div className="mb-6"><h1 className="text-2xl font-bold">Vamos <span className="text-red-500">criar sua conta,</span></h1><h1 className="text-2xl font-bold">sua refeição te espera</h1>
        <p className="text-sm text-gray-500 mt-2">Já tem conta? <button type="button" className="text-red-500" onClick={() => ir('entrar')}>Entrar</button></p></div>
      <div className="flex flex-col gap-4 flex-1">
        {!API_CONFIGURADA && <AvisoSemApi />}
        <Campo rotulo="Nome completo" autoComplete="name" value={f.valores.nome} onChange={x => f.definir('nome', x)} erro={f.erros.nome} />
        <Campo rotulo="E-mail" type="email" autoComplete="email" value={f.valores.email} onChange={x => f.definir('email', x)} erro={f.erros.email} />
        <CampoSenha rotulo="Senha" autoComplete="new-password" value={f.valores.senha} onChange={x => f.definir('senha', x)} erro={f.erros.senha} />
        {f.valores.senha && <ul className="text-xs space-y-1">{reqs.map(r => <li key={r.rotulo} className={r.ok ? 'text-green-600' : 'text-gray-400'}>{r.ok ? <Check className="ico" aria-hidden /> : <Circle className="ico" aria-hidden />} {r.rotulo}</li>)}</ul>}
        <label className="flex items-start gap-3 text-xs text-gray-500"><input type="checkbox" className="mt-0.5 accent-red-500 w-4 h-4" checked={f.valores.termos} onChange={e => { f.definir('termos', e.target.checked); setErroTermos(undefined); }} />
          <span>Concordo com os <span className="text-blue-500">Termos de Uso</span> e a <span className="text-blue-500">Política de Privacidade</span>.</span></label>
        {erroTermos && <p className="text-red-500 text-xs -mt-2">{erroTermos}</p>}
        <AlertaErro mensagem={f.erroGeral} />
        <Botao type="submit" bloco carregando={f.enviando}>CRIAR CONTA</Botao>
      </div>
    </form>
  );
}

export function Telefone({ ir, setTelefoneCadastro }: Estado) {
  const f = useFormulario({ telefone: '' }, { telefone: [v.telefone()] });
  const enviar = async () => { if (await f.enviar(async d => { await enviarCodigoSms(somenteDigitos(d.telefone)); setTelefoneCadastro(d.telefone); })) ir('verificar-telefone'); };
  return (
    <div className="flex flex-col min-h-screen bg-white px-6 py-10 fade-in">
      <div className="mb-8"><h2 className="text-xl font-bold text-gray-800">Falta pouco para</h2><h2 className="text-xl font-bold">começar no <span className="text-red-500">{APP_NAME}</span></h2>
        <p className="text-sm text-gray-500 mt-2">Informe seu celular para confirmar sua conta e receber atualizações do pedido.</p></div>
      <div className="flex flex-col gap-4">
        <Campo rotulo="Celular com DDD" type="tel" autoComplete="tel" prefixo="🇧🇷 +55" value={f.valores.telefone} onChange={x => f.definir('telefone', x)} mascara={mascaraTelefone} erro={f.erros.telefone} placeholder="(11) 99999-9999" />
        <AlertaErro mensagem={f.erroGeral} />
        <Botao bloco carregando={f.enviando} onClick={enviar}>ENVIAR CÓDIGO</Botao>
      </div>
    </div>
  );
}

export function VerificarTelefone({ ir, telefoneCadastro }: Estado) {
  const [codigo, setCodigo] = useState(''); const [erro, setErro] = useState<string | null>(null); const [ocupado, setOcupado] = useState(false); const [espera, setEspera] = useState(30);
  useEffect(() => { if (espera <= 0) return; const t = setTimeout(() => setEspera(e => e - 1), 1000); return () => clearTimeout(t); }, [espera]);
  const verificar = async () => {
    if (!/^\d{6}$/.test(codigo)) { setErro('Digite os 6 dígitos do código.'); return; }
    setOcupado(true); setErro(null);
    try { await verificarCodigoSms(somenteDigitos(telefoneCadastro), codigo); ir('localizacao'); } catch (e) { setErro(e instanceof Error ? e.message : 'Código inválido.'); } finally { setOcupado(false); }
  };
  const reenviar = async () => { try { const r = await enviarCodigoSms(somenteDigitos(telefoneCadastro)); setEspera(r.reenviarEmSegundos || 30); setErro(null); } catch (e) { setErro(e instanceof Error ? e.message : 'Falha ao reenviar.'); } };
  return (
    <div className="flex flex-col min-h-screen bg-white px-6 py-6 fade-in">
      <CabecalhoTela titulo="Verificar celular" aoVoltar={() => ir('telefone')} />
      <p className="text-sm text-gray-500 mb-6 px-1">Digite o código de 6 dígitos enviado para <strong>{telefoneCadastro}</strong>.</p>
      <Campo inputMode="numeric" autoComplete="one-time-code" value={codigo} onChange={x => { setCodigo(x); setErro(null); }} mascara={x => somenteDigitos(x).slice(0, 6)} erro={erro ?? undefined} placeholder="000000" className="text-center text-2xl tracking-[0.5em] font-bold" />
      <button disabled={espera > 0} onClick={reenviar} className={`text-sm font-semibold mt-3 self-start ${espera > 0 ? 'text-gray-400' : 'text-red-500'}`}>{espera > 0 ? `Reenviar em ${espera}s` : 'Reenviar código'}</button>
      <Botao bloco carregando={ocupado} className="mt-6" onClick={verificar}>VERIFICAR</Botao>
    </div>
  );
}

export function EsqueciSenha({ ir, setEmailRecuperacao }: Estado) {
  const f = useFormulario({ email: '' }, { email: [v.email()] });
  const enviar = async () => { if (await f.enviar(async d => { await recuperarSenha(d.email.trim()); setEmailRecuperacao(d.email.trim()); })) ir('verifique-email'); };
  return (
    <div className="flex flex-col min-h-screen bg-white px-6 py-6 fade-in">
      <CabecalhoTela titulo="Recuperar senha" aoVoltar={() => ir('entrar')} />
      <p className="text-sm text-gray-500 mb-6 px-1">Informe seu e-mail e enviaremos um link para criar uma nova senha.</p>
      <div className="flex flex-col gap-4"><Campo rotulo="E-mail" type="email" value={f.valores.email} onChange={x => f.definir('email', x)} erro={f.erros.email} /><AlertaErro mensagem={f.erroGeral} />
        <Botao bloco carregando={f.enviando} onClick={enviar}>ENVIAR LINK</Botao></div>
    </div>
  );
}

export function VerifiqueEmail({ ir, emailRecuperacao }: Estado) {
  return (
    <div className="flex flex-col min-h-screen bg-white px-6 py-6 fade-in">
      <CabecalhoTela titulo="Verifique seu e-mail" aoVoltar={() => ir('esqueci-senha')} />
      <div className="text-center py-10"><Tile icone={MailCheck} tamanho={80} className="rounded-[28px] mb-4" /><p className="text-sm text-gray-600">Se <strong>{emailRecuperacao}</strong> estiver cadastrado, você receberá as instruções em instantes.</p><p className="text-xs text-gray-400 mt-3">Confira também a caixa de spam.</p></div>
      <Botao bloco onClick={() => ir('entrar')}>VOLTAR AO LOGIN</Botao>
    </div>
  );
}
