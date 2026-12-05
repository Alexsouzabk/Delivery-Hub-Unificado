import { ArrowLeft } from 'lucide-react';
import { APP_NAME } from '../config';
import { API_CONFIGURADA } from '../config';
import { entrar } from '../services/auth';
import { useFormulario } from '../lib/useFormulario';
import { v } from '../lib/validators';
import { AlertaErro, AvisoSemApi, Botao, Campo, CampoSenha, Icone, TRACO } from '../ui';
import { Perfil } from '../lib/session';

const regras = { login: [v.email()], senha: [v.obrigatorio('Informe a senha')] };

export default function LoginPainel({ perfil, titulo, subtitulo, icone: Marca, aoEntrar, aoVoltar }: {
  perfil: Extract<Perfil, 'lojista' | 'admin'>; titulo: string; subtitulo: string; icone: Icone;
  aoEntrar: () => void; aoVoltar: () => void;
}) {
  const f = useFormulario({ login: '', senha: '' }, regras);

  const submeter = async () => {
    const ok = await f.enviar(async d => { await entrar(perfil, { login: d.login.trim(), senha: d.senha }); });
    if (ok) aoEntrar();
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 fade-in" style={{ background: 'var(--gradient-hero)' }}>
      <form onSubmit={e => { e.preventDefault(); void submeter(); }} noValidate
        className="w-full max-w-md bg-white rounded-[32px] border border-[#E2EAF2] shadow-[0_30px_60px_-30px_rgba(16,45,80,0.45)] p-8 flex flex-col gap-4">
        <div className="text-center mb-2">
          <div className="w-16 h-16 mx-auto rounded-[22px] flex items-center justify-center bg-[#102D50] text-white shadow-[0_16px_30px_-14px_rgba(16,45,80,0.8)]"><Marca size={28} strokeWidth={TRACO} /></div>
          <h1 className="text-2xl font-extrabold text-[#102D50] tracking-tight mt-4">{titulo}</h1>
          <p className="text-sm text-gray-500 mt-1">{subtitulo} · {APP_NAME}</p>
        </div>
        {!API_CONFIGURADA && <AvisoSemApi />}
        <Campo rotulo="E-mail" type="email" autoComplete="username" value={f.valores.login} onChange={x => f.definir('login', x)} erro={f.erros.login} placeholder="voce@empresa.com.br" />
        <CampoSenha rotulo="Senha" autoComplete="current-password" value={f.valores.senha} onChange={x => f.definir('senha', x)} erro={f.erros.senha} placeholder="Sua senha" />
        <AlertaErro mensagem={f.erroGeral} />
        <Botao type="submit" bloco carregando={f.enviando}>ENTRAR</Botao>
        <button type="button" onClick={aoVoltar} className="text-sm font-semibold text-[#718096] hover:text-[#102D50] inline-flex items-center justify-center gap-1.5"><ArrowLeft size={15} strokeWidth={TRACO} /> Voltar ao início</button>
      </form>
    </div>
  );
}
