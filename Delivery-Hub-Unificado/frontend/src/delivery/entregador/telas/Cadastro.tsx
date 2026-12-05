import { BatteryCharging, Bike, Car, Check, Circle, ClipboardList, Cloud, Hourglass, MapPin, Motorbike, PartyPopper, Scooter, Store, TriangleAlert } from 'lucide-react';
import { Tile, type Icone } from '../../ui';
import { useEffect, useMemo, useState } from 'react';
import { Ctx } from '../ctx';
import { TelaCadastro, EnvioFoto, CabecalhoCadastro } from '../componentes';
import { useFormulario } from '../../lib/useFormulario';
import { regrasConta, requisitosSenha, v } from '../../lib/validators';
import { mascaraCPF, mascaraPlaca, mascaraTelefone, somenteDigitos } from '../../lib/format';
import { BANCOS, rotuloVeiculo } from '../../lib/referencias';
import { enviarCodigoSms, verificarCodigoSms } from '../../services/auth';
import { concluirCadastro, enviarDocumento, regioesAtendidas } from '../../services/entregador';
import { marcarSessaoAtiva } from '../../lib/session';
import { useAsync } from '../../lib/useAsync';
import { AlertaErro, Botao, Campo, CampoSenha, Carga, Seletor, Selo } from '../../ui';
import { TipoEntrega, Veiculo } from '../../types/entregador';
import { cn } from '../../utils/cn';

const Termos = ({ marcado, aoMudar, erro }: { marcado: boolean; aoMudar: (b: boolean) => void; erro?: string }) => (
  <div>
    <label className="flex items-start gap-3 cursor-pointer">
      <input type="checkbox" className="mt-0.5 w-5 h-5 accent-red-500" checked={marcado} onChange={e => aoMudar(e.target.checked)} />
      <span className="text-xs text-gray-500 leading-relaxed">Li e concordo com os <span className="text-red-500 font-semibold">Termos e Condições de Uso</span> e a <span className="text-red-500 font-semibold">Política de Privacidade</span>.</span>
    </label>
    {erro && <p className="text-red-500 text-xs mt-1 ml-8" role="alert">{erro}</p>}
  </div>
);

/* 1 ── Dados pessoais */
export function CadastroDados({ ir, cadastro, atualizarCadastro }: Ctx) {
  const f = useFormulario(
    { nome: cadastro.nome, cpf: cadastro.cpf, telefone: cadastro.telefone, email: cadastro.email, termos: false as boolean },
    { nome: [v.nomeCompleto()], cpf: [v.cpf()], telefone: [v.telefone()], email: [v.email()] },
  );
  const [erroTermos, setErroTermos] = useState<string>();
  const avancar = async () => {
    if (!f.valores.termos) { setErroTermos('Aceite os termos para continuar'); }
    const ok = await f.enviar(async d => {
      if (!d.termos) throw new Error('Aceite os termos para continuar.');
      await enviarCodigoSms(somenteDigitos(d.telefone));
      atualizarCadastro({ nome: d.nome.trim(), cpf: d.cpf, telefone: d.telefone, email: d.email.trim().toLowerCase() });
    });
    if (ok) ir('cadastro-sms');
  };
  return (
    <TelaCadastro passo={1} aoVoltar={() => ir('boas-vindas')} titulo="Bem-vindo, entregador!" subtitulo="Digite seus dados pessoais. Vamos enviar um código por SMS."
      rodape={<><AlertaErro mensagem={f.erroGeral} /><Botao bloco carregando={f.enviando} onClick={avancar}>CONFIRMAR</Botao></>}>
      <Campo rotulo="Nome completo" autoComplete="name" value={f.valores.nome} onChange={x => f.definir('nome', x)} erro={f.erros.nome} placeholder="Como está no seu documento" />
      <Campo rotulo="CPF" inputMode="numeric" value={f.valores.cpf} onChange={x => f.definir('cpf', x)} mascara={mascaraCPF} erro={f.erros.cpf} placeholder="000.000.000-00" />
      <Campo rotulo="Celular com DDD" type="tel" autoComplete="tel" value={f.valores.telefone} onChange={x => f.definir('telefone', x)} mascara={mascaraTelefone} erro={f.erros.telefone} prefixo="🇧🇷 +55" placeholder="(11) 99999-9999" />
      <Campo rotulo="E-mail" type="email" autoComplete="email" value={f.valores.email} onChange={x => f.definir('email', x)} erro={f.erros.email} placeholder="voce@email.com" />
      <Termos marcado={f.valores.termos} aoMudar={x => { f.definir('termos', x); setErroTermos(undefined); }} erro={erroTermos} />
    </TelaCadastro>
  );
}

/* 2 ── Código SMS */
export function CadastroSMS({ ir, cadastro, atualizarCadastro }: Ctx) {
  const [codigo, setCodigo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [espera, setEspera] = useState(30);
  useEffect(() => { if (espera <= 0) return; const t = setTimeout(() => setEspera(e => e - 1), 1000); return () => clearTimeout(t); }, [espera]);

  const verificar = async () => {
    if (!/^\d{6}$/.test(codigo)) { setErro('Digite os 6 dígitos do código.'); return; }
    setCarregando(true); setErro(null);
    try { const r = await verificarCodigoSms(somenteDigitos(cadastro.telefone), codigo); atualizarCadastro({ tokenCadastro: r.tokenCadastro }); ir('cadastro-senha'); }
    catch (e) { setErro(e instanceof Error ? e.message : 'Código inválido.'); }
    finally { setCarregando(false); }
  };
  const reenviar = async () => {
    setErro(null);
    try { const r = await enviarCodigoSms(somenteDigitos(cadastro.telefone)); setEspera(r.reenviarEmSegundos || 30); setCodigo(''); }
    catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível reenviar.'); }
  };
  return (
    <TelaCadastro passo={2} aoVoltar={() => ir('cadastro-dados')} titulo="Verifique seu celular" subtitulo={`Digite o código de 6 dígitos enviado para ${cadastro.telefone}.`}
      rodape={<Botao bloco carregando={carregando} onClick={verificar}>VERIFICAR</Botao>}>
      <Campo rotulo="Código SMS" inputMode="numeric" autoComplete="one-time-code" value={codigo} onChange={x => { setCodigo(x); setErro(null); }} mascara={x => somenteDigitos(x).slice(0, 6)} erro={erro ?? undefined} placeholder="000000" className="text-center text-2xl tracking-[0.5em] font-bold" />
      <button type="button" disabled={espera > 0} onClick={reenviar} className={cn('text-sm font-semibold self-start', espera > 0 ? 'text-gray-400' : 'text-red-500')}>
        {espera > 0 ? `Reenviar código em ${espera}s` : 'Não recebi o código — reenviar'}
      </button>
    </TelaCadastro>
  );
}

/* 3 ── Senha */
export function CadastroSenha({ ir, atualizarCadastro }: Ctx) {
  const [senha, setSenha] = useState(''); const [conf, setConf] = useState(''); const [erro, setErro] = useState<string | null>(null);
  const reqs = requisitosSenha(senha);
  const avancar = () => {
    if (!reqs.every(r => r.ok)) { setErro('A senha não atende a todos os requisitos.'); return; }
    if (senha !== conf) { setErro('As senhas não coincidem.'); return; }
    atualizarCadastro({ senha }); ir('cadastro-tipo');
  };
  return (
    <TelaCadastro passo={3} aoVoltar={() => ir('cadastro-sms')} titulo="Crie sua senha" subtitulo="Você usará o e-mail e esta senha para entrar no aplicativo."
      rodape={<><AlertaErro mensagem={erro} /><Botao bloco onClick={avancar}>CONFIRMAR</Botao></>}>
      <CampoSenha rotulo="Senha" autoComplete="new-password" value={senha} onChange={x => { setSenha(x); setErro(null); }} />
      <CampoSenha rotulo="Confirme a senha" autoComplete="new-password" value={conf} onChange={x => { setConf(x); setErro(null); }} />
      {senha.length > 0 && <div className="bg-gray-50 rounded-xl p-4 space-y-2"><p className="text-xs font-semibold text-gray-600">Sua senha deve conter:</p>
        {reqs.map(r => <div key={r.rotulo} className="flex items-center gap-2 text-xs"><span className={r.ok ? 'text-green-500' : 'text-gray-300'}>{r.ok ? <Check className="ico" aria-hidden /> : <Circle className="ico" aria-hidden />}</span><span className={r.ok ? 'text-green-600' : 'text-gray-400'}>{r.rotulo}</span></div>)}</div>}
    </TelaCadastro>
  );
}

/* 4 ── Tipo de entrega */
const tipos: { id: TipoEntrega; titulo: string; texto: string; icone: Icone }[] = [
  { id: 'nuvem', titulo: 'Nuvem', texto: 'Trabalhe no horário que quiser, em qualquer região atendida.', icone: Cloud },
  { id: 'fixo', titulo: 'Fixo em restaurante', texto: 'Já trabalha em um restaurante parceiro? Use o app para as entregas dele.', icone: Store },
];
export function CadastroTipo({ ir, cadastro, atualizarCadastro }: Ctx) {
  const [sel, setSel] = useState<TipoEntrega[]>(cadastro.tipoEntrega);
  const alternar = (t: TipoEntrega) => setSel(s => (s.includes(t) ? s.filter(x => x !== t) : [...s, t]));
  return (
    <TelaCadastro passo={4} aoVoltar={() => ir('cadastro-senha')} titulo="Como deseja fazer entregas?" subtitulo="Escolha uma ou as duas opções."
      rodape={<Botao bloco disabled={sel.length === 0} onClick={() => { atualizarCadastro({ tipoEntrega: sel }); ir('cadastro-regiao'); }}>CONFIRMAR</Botao>}>
      {tipos.map(t => { const ativo = sel.includes(t.id); return (
        <button key={t.id} type="button" onClick={() => alternar(t.id)} aria-pressed={ativo} className={cn('w-full text-left rounded-2xl border-2 p-4 transition', ativo ? 'border-red-500 bg-red-50' : 'border-gray-200')}>
          <div className="flex items-center gap-3"><Tile icone={t.icone} tamanho={44} /><h3 className={cn('font-bold text-sm flex-1', ativo && 'text-red-600')}>{t.titulo}</h3><span className={cn('w-6 h-6 rounded-full border-2 flex items-center justify-center text-white text-xs', ativo ? 'bg-red-500 border-red-500' : 'border-gray-300')}>{ativo && <Check className="ico" aria-hidden />}</span></div>
          <p className="text-xs text-gray-500 mt-2">{t.texto}</p></button>); })}
    </TelaCadastro>
  );
}

/* 5 ── Região */
export function CadastroRegiao({ ir, cadastro, atualizarCadastro }: Ctx) {
  const req = useAsync(s => regioesAtendidas(s), [], [] as string[]);
  const [busca, setBusca] = useState(''); const [sel, setSel] = useState(cadastro.regiao);
  const lista = useMemo(() => req.data.filter(r => r.toLowerCase().includes(busca.toLowerCase())), [req.data, busca]);
  return (
    <TelaCadastro passo={5} aoVoltar={() => ir('cadastro-tipo')} titulo="Onde você quer entregar?" subtitulo="Escolha a região de atendimento."
      rodape={<Botao bloco disabled={!sel} onClick={() => { atualizarCadastro({ regiao: sel }); ir('cadastro-veiculo'); }}>PRÓXIMO</Botao>}>
      <Campo placeholder="Buscar região" value={busca} onChange={setBusca} />
      <Carga carregando={req.carregando} erro={req.erro} onTentar={req.recarregar} vazio={lista.length === 0} iconeVazio={MapPin} tituloVazio={req.data.length ? 'Nenhuma região encontrada' : 'Nenhuma região disponível'} textoVazio={req.semApi ? 'A API ainda não está configurada.' : undefined}>
        <div className="rounded-xl border border-gray-100 max-h-80 overflow-y-auto">{lista.map(r => (
          <button key={r} type="button" onClick={() => setSel(r)} className={cn('w-full text-left px-4 py-3 border-b border-gray-50 text-sm flex justify-between', sel === r ? 'bg-red-50 text-red-600 font-semibold' : 'text-gray-700 hover:bg-gray-50')}>{r}{sel === r && <Check className="ico" aria-hidden />}</button>))}</div>
      </Carga>
    </TelaCadastro>
  );
}

/* 6 ── Veículo (+ CNH e placa quando motorizado) */
const veiculos: { id: Veiculo; icone: Icone; motor: boolean }[] = [
  { id: 'bicicleta', icone: Bike, motor: false }, { id: 'moto', icone: Motorbike, motor: true }, { id: 'patinete', icone: Scooter, motor: false }, { id: 'carro', icone: Car, motor: true }, { id: 'ebike', icone: BatteryCharging, motor: false },
];
export function CadastroVeiculo({ ir, cadastro, atualizarCadastro }: Ctx) {
  const [veic, setVeic] = useState<Veiculo | ''>(cadastro.veiculo);
  const motor = veiculos.find(x => x.id === veic)?.motor ?? false;
  const f = useFormulario({ cnh: cadastro.cnh, placa: cadastro.placa }, motor ? { cnh: [v.cnh()], placa: [v.placa()] } : {});
  const avancar = async () => { if (!veic) return; if (await f.enviar(async d => { atualizarCadastro({ veiculo: veic, cnh: motor ? somenteDigitos(d.cnh) : '', placa: motor ? d.placa : '' }); })) ir('cadastro-foto-doc'); };
  return (
    <TelaCadastro passo={6} aoVoltar={() => ir('cadastro-regiao')} titulo="Escolha seu veículo" subtitulo="Você poderá alterar depois no app."
      rodape={<Botao bloco disabled={!veic} carregando={f.enviando} onClick={avancar}>PRÓXIMO</Botao>}>
      <div className="grid grid-cols-3 gap-3">{veiculos.map(x => (
        <button key={x.id} type="button" onClick={() => setVeic(x.id)} aria-pressed={veic === x.id} className={cn('flex flex-col items-center gap-2 py-5 rounded-2xl border-2 transition', veic === x.id ? 'border-red-500 bg-red-50' : 'border-gray-200 bg-gray-50')}>
          <x.icone size={28} strokeWidth={1.75} aria-hidden /><span className={cn('text-xs font-semibold', veic === x.id ? 'text-red-600' : 'text-gray-600')}>{rotuloVeiculo[x.id]}</span></button>))}</div>
      {veic && (motor ? <>
        <div className="bg-gray-50 border border-gray-100 rounded-xl p-4 text-xs text-gray-600"><ClipboardList className="ico" aria-hidden /> Para {rotuloVeiculo[veic].toLowerCase()} é necessária CNH válida (categoria {veic === 'moto' ? 'A' : 'B'}) e o veículo no seu nome ou com autorização.</div>
        <Campo rotulo="Número da CNH" inputMode="numeric" value={f.valores.cnh} onChange={x => f.definir('cnh', x)} mascara={x => somenteDigitos(x).slice(0, 11)} erro={f.erros.cnh} placeholder="11 dígitos" />
        <Campo rotulo="Placa" value={f.valores.placa} onChange={x => f.definir('placa', x)} mascara={mascaraPlaca} erro={f.erros.placa} placeholder="ABC1D23" />
      </> : <div className="bg-gray-50 border border-gray-100 rounded-xl p-4 text-xs text-gray-600"><ClipboardList className="ico" aria-hidden /> Para este veículo, envie uma foto do RG (frente e verso) na próxima etapa.</div>)}
      <AlertaErro mensagem={f.erroGeral} />
    </TelaCadastro>
  );
}

/* 7 ── Documento (frente e verso) */
export function CadastroFotoDoc({ ir, cadastro }: Ctx) {
  const [frente, setFrente] = useState(false); const [verso, setVerso] = useState(false);
  const doc = cadastro.veiculo === 'moto' || cadastro.veiculo === 'carro' ? 'CNH' : 'RG';
  const enviar = (tipo: 'doc_frente' | 'doc_verso') => async (arq: File) => {
    if (!cadastro.tokenCadastro) throw new Error('Valide seu celular novamente antes de enviar documentos.');
    await enviarDocumento(cadastro.tokenCadastro, tipo, arq);
  };
  return (
    <TelaCadastro passo={7} aoVoltar={() => ir('cadastro-veiculo')} titulo={`Foto do ${doc}`} subtitulo="Foto nítida, bem iluminada e sem cortes. O documento deve estar aberto e dentro da validade."
      rodape={<Botao bloco disabled={!(frente && verso)} onClick={() => ir('cadastro-foto-rosto')}>PRÓXIMO</Botao>}>
      <EnvioFoto rotulo={`Frente do ${doc}`} camera="environment" enviar={enviar('doc_frente')} aoEnviado={() => setFrente(true)} />
      <EnvioFoto rotulo={`Verso do ${doc}`} camera="environment" enviar={enviar('doc_verso')} aoEnviado={() => setVerso(true)} />
    </TelaCadastro>
  );
}

/* 8 ── Selfie */
export function CadastroFotoRosto({ ir, cadastro }: Ctx) {
  const [ok, setOk] = useState(false);
  return (
    <TelaCadastro passo={8} aoVoltar={() => ir('cadastro-foto-doc')} titulo="Foto do rosto" subtitulo="Rosto inteiro visível, boa iluminação, sem capacete, boné ou óculos escuros. Ela aparecerá no seu perfil."
      rodape={<Botao bloco disabled={!ok} onClick={() => ir('cadastro-banco')}>PRÓXIMO</Botao>}>
      <EnvioFoto rotulo="Selfie" camera="user" dica="Posicione o rosto no centro da imagem" aoEnviado={() => setOk(true)}
        enviar={async arq => { if (!cadastro.tokenCadastro) throw new Error('Valide seu celular novamente antes de enviar a foto.'); await enviarDocumento(cadastro.tokenCadastro, 'selfie', arq); }} />
    </TelaCadastro>
  );
}

/* 9 ── Dados bancários + envio final */
export function CadastroBanco({ ir, cadastro, atualizarCadastro, aoEntrar }: Ctx) {
  const f = useFormulario(
    { banco: cadastro.banco, tipoConta: cadastro.tipoConta as string, agencia: cadastro.agencia, conta: cadastro.conta, digito: cadastro.digitoConta, chavePix: cadastro.chavePix, termos: false as boolean },
    { banco: [v.obrigatorio('Selecione o banco')], agencia: [x => (/^\d{3,4}$/.test(x) ? null : 'Agência inválida (3 ou 4 dígitos)')], conta: [x => (/^\d{4,12}$/.test(x) ? null : 'Número da conta inválido')], digito: [x => (/^[0-9xX]$/.test(x) ? null : 'Dígito inválido')], chavePix: [x => (x.trim() === '' ? null : v.pix()(x))] },
  );
  const finalizar = async () => {
    const ok = await f.enviar(async d => {
      const regra = regrasConta[d.banco];
      if (regra) {
        const esperado = d.tipoConta === 'corrente' ? regra.corrente : regra.poupanca;
        if (esperado === null) throw new Error(`${d.banco} não aceita conta poupança para repasses.`);
        if (d.conta.length !== esperado) throw new Error(`A conta do ${d.banco} deve ter ${esperado} dígitos, sem o dígito verificador.`);
      }
      if (!d.termos) throw new Error('Aceite os termos para finalizar.');
      if (!cadastro.tokenCadastro) throw new Error('Sessão de cadastro expirada. Valide seu celular novamente.');
      const novo = { ...cadastro, banco: d.banco, tipoConta: d.tipoConta as 'corrente' | 'poupanca', agencia: d.agencia, conta: d.conta, digitoConta: d.digito.toUpperCase(), chavePix: d.chavePix.trim() };
      const r = await concluirCadastro({ ...novo, tokenCadastro: cadastro.tokenCadastro });
      marcarSessaoAtiva('entregador');
      atualizarCadastro({ ...novo, senha: '' });
    });
    if (ok) { aoEntrar(); ir('cadastro-analise'); }
  };
  const E = f.erros as Record<string, string | undefined>;
  return (
    <TelaCadastro passo={9} aoVoltar={() => ir('cadastro-foto-rosto')} titulo="Dados bancários" subtitulo="A conta precisa estar no seu CPF. Não aceitamos contas de terceiros."
      rodape={<><AlertaErro mensagem={f.erroGeral} /><Botao bloco carregando={f.enviando} onClick={finalizar}>FINALIZAR CADASTRO</Botao></>}>
      <Seletor rotulo="Banco" value={f.valores.banco} onChange={x => f.definir('banco', x)} erro={E.banco} placeholder="Selecione seu banco" opcoes={BANCOS.map(b => ({ valor: b, rotulo: b }))} />
      <Seletor rotulo="Tipo de conta" value={f.valores.tipoConta} onChange={x => f.definir('tipoConta', x)} opcoes={[{ valor: 'corrente', rotulo: 'Conta corrente' }, { valor: 'poupanca', rotulo: 'Conta poupança' }]} />
      <Campo rotulo="Agência (sem dígito)" inputMode="numeric" value={f.valores.agencia} onChange={x => f.definir('agencia', x)} mascara={x => somenteDigitos(x).slice(0, 4)} erro={E.agencia} placeholder="0001" />
      <div className="flex gap-3"><div className="flex-1"><Campo rotulo="Conta" inputMode="numeric" value={f.valores.conta} onChange={x => f.definir('conta', x)} mascara={x => somenteDigitos(x).slice(0, 12)} erro={E.conta} /></div><div className="w-24"><Campo rotulo="Dígito" value={f.valores.digito} onChange={x => f.definir('digito', x)} mascara={x => x.slice(0, 1)} erro={E.digito} /></div></div>
      <Campo rotulo="Chave PIX (opcional)" value={f.valores.chavePix} onChange={x => f.definir('chavePix', x)} erro={E.chavePix} ajuda="CPF, e-mail, telefone (+55…) ou chave aleatória" />
      <Termos marcado={f.valores.termos} aoMudar={x => f.definir('termos', x)} />
    </TelaCadastro>
  );
}

/* Acompanhamento da análise (status real vindo da API) */
export function CadastroAnalise({ ir, perfil, recarregarPerfil, sairDaConta }: Ctx) {
  const status = perfil?.cadastroStatus ?? 'analise';
  return (
    <div className="flex flex-col min-h-screen bg-white fade-in">
      <CabecalhoCadastro aoVoltar={() => ir('boas-vindas')} titulo="Análise do cadastro" />
      <div className="px-5 py-4 flex-1 space-y-4">
        <div className="text-center"><div className="text-5xl mb-2">{status === 'aprovado' ? <PartyPopper className="ico" aria-hidden /> : status === 'reprovado' ? <TriangleAlert className="ico" aria-hidden /> : <Hourglass className="ico" aria-hidden />}</div>
          <h2 className="font-bold text-lg text-gray-800">{status === 'aprovado' ? 'Cadastro aprovado!' : status === 'reprovado' ? 'Precisamos de ajustes' : 'Estamos analisando seus dados'}</h2>
          <p className="text-sm text-gray-500 mt-1">{status === 'aprovado' ? 'Você já pode começar a entregar.' : status === 'reprovado' ? perfil?.motivoReprovacao ?? 'Reenvie os documentos solicitados.' : 'Você será avisado assim que a análise terminar.'}</p></div>
        {perfil && <div className="bg-gray-50 border border-gray-100 rounded-2xl p-4 text-sm space-y-1">
          <p className="font-bold text-gray-800">{perfil.nome}</p><p className="text-gray-500">{rotuloVeiculo[perfil.veiculo]} · {perfil.regiao}</p><Selo tom={status === 'aprovado' ? 'verde' : status === 'reprovado' ? 'vermelho' : 'amarelo'}>{status === 'aprovado' ? 'Aprovado' : status === 'reprovado' ? 'Reprovado' : 'Em análise'}</Selo></div>}
      </div>
      <div className="px-5 pb-8 flex flex-col gap-3">
        {status === 'aprovado' && <Botao bloco onClick={() => ir('home')}>ENTRAR NO APP</Botao>}
        {status === 'reprovado' && <Botao bloco onClick={() => ir('reenviar-docs')}>REENVIAR DOCUMENTOS</Botao>}
        {status !== 'aprovado' && <Botao bloco variante="contorno" onClick={recarregarPerfil}>ATUALIZAR STATUS</Botao>}
        <button onClick={() => ir('suporte')} className="text-red-500 font-semibold text-sm py-2">Preciso de ajuda</button>
        <button onClick={() => void sairDaConta()} className="text-gray-400 text-xs py-1">Sair da conta</button>
      </div>
    </div>
  );
}
