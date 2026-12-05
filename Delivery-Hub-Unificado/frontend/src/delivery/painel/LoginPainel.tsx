import { APP_NAME } from '../config';
import { API_CONFIGURADA } from '../config';
import { entrar } from '../services/auth';
import { useFormulario } from '../lib/useFormulario';
import { v } from '../lib/validators';
import { AlertaErro, AvisoSemApi, Botao, Campo, CampoSenha } from '../ui';
import { Perfil } from '../lib/session';

const regras = { login: [v.email()], senha: [v.obrigatorio('Informe a senha')] };

export default function LoginPainel({ perfil, titulo, subtitulo, icone, aoEntrar, aoVoltar }: {
  perfil: Extract<Perfil, 'lojista' | 'admin'>; titulo: string; subtitulo: string; icone: string;
  aoEntrar: () => void; aoVoltar: () => void;
}) {
  const f = useFormulario({ login: '', senha: '' }, regras);

  const submeter = async () => {
    const ok = await f.enviar(async d => { await entrar(perfil, { login: d.login.trim(), senha: d.senha }); });
    if (ok) aoEntrar();
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4 fade-in">
      <form onSubmit={e => { e.preventDefault(); void submeter(); }} noValidate
        className="w-full max-w-md bg-white rounded-2xl border border-gray-100 shadow-sm p-8 flex flex-col gap-4">
        <div className="text-center mb-2">
          <div className="w-16 h-16 mx-auto rounded-2xl flex items-center justify-center text-3xl shadow-lg" style={{ background: 'linear-gradient(135deg,#287BB8,#174B7A)' }}>{icone}</div>
          <h1 className="text-2xl font-bold text-gray-800 mt-4">{titulo}</h1>
          <p className="text-sm text-gray-500 mt-1">{subtitulo} · {APP_NAME}</p>
        </div>
        {!API_CONFIGURADA && <AvisoSemApi />}
        <Campo rotulo="E-mail" type="email" autoComplete="username" value={f.valores.login} onChange={x => f.definir('login', x)} erro={f.erros.login} placeholder="voce@empresa.com.br" />
        <CampoSenha rotulo="Senha" autoComplete="current-password" value={f.valores.senha} onChange={x => f.definir('senha', x)} erro={f.erros.senha} placeholder="Sua senha" />
        <AlertaErro mensagem={f.erroGeral} />
        <Botao type="submit" bloco carregando={f.enviando}>ENTRAR</Botao>
        <button type="button" onClick={aoVoltar} className="text-sm text-gray-500 hover:text-gray-700">← Voltar ao início</button>
      </form>
    </div>
  );
}
