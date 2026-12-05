import { ArrowRight, Bike, ChartColumn, Check, CircleCheck, CircleHelp, ClipboardList, House, LogOut, MapPin, MessageCircle, Moon, Package, PartyPopper, Radar, Ruler, ShoppingBag, Star, Store, Timer, Wallet } from 'lucide-react';
import { Tile } from '../../ui';
import { useState } from 'react';
import { Ctx } from '../ctx';
import { BarraInferior, CabecalhoCadastro, EnvioFoto } from '../componentes';
import { useAsync } from '../../lib/useAsync';
import { useFormulario } from '../../lib/useFormulario';
import { v } from '../../lib/validators';
import { dataHora, mascaraCPF, mascaraTelefone, moeda, numero } from '../../lib/format';
import { mensagemDeErro } from '../../lib/api';
import { rotuloVeiculo } from '../../lib/referencias';
import * as svc from '../../services/entregador';
import { Entrega, EntregaStatus, ResumoGanhos, Veiculo } from '../../types/entregador';
import { AlertaErro, AlertaSucesso, AreaTexto, Avatar, AvisoSemApi, Botao, Campo, Carga, CabecalhoTela, Cartao, Confirmacao, Estrelas, Indicador, Interruptor, Selo, Seletor } from '../../ui';

const Pagina = ({ ativa, ctx, titulo, children }: { ativa: Parameters<typeof BarraInferior>[0]['ativa']; ctx: Ctx; titulo: string; children: React.ReactNode }) => (
  <div className="flex flex-col bg-white min-h-screen pb-24 fade-in"><CabecalhoTela titulo={titulo} />
    <div className="px-5 space-y-4">{children}</div><BarraInferior ativa={ativa} ir={ctx.ir} emEntrega={!!ctx.entregaAtiva} /></div>
);

function CartaoCorrida({ e, aceitando, aoAceitar }: { e: Entrega; aceitando: boolean; aoAceitar: () => void }) {
  return (
    <Cartao className="p-4">
      <div className="flex justify-between items-start gap-3 mb-2">
        <div><p className="font-bold text-gray-800 text-sm">{e.restaurante}</p><p className="text-xs text-gray-500 mt-0.5"><MapPin className="ico" aria-hidden /> {e.endRestaurante}</p></div>
        <div className="text-right"><p className="font-black text-green-600">{moeda(e.valor + e.gorjeta)}</p>{e.gorjeta > 0 && <p className="text-xs text-orange-500">inclui {moeda(e.gorjeta)} de gorjeta</p>}</div>
      </div>
      <div className="border-t border-dashed border-gray-200 py-2 text-xs"><p className="text-gray-500"><House className="ico" aria-hidden /> Entrega para</p><p className="font-medium text-gray-700 text-sm">{e.cliente}</p><p className="text-gray-500">{e.endCliente}</p></div>
      <div className="flex gap-2 text-xs text-gray-500 mb-3"><Selo><Ruler className="ico" aria-hidden /> {numero(e.distanciaKm)} km</Selo><Selo><Timer className="ico" aria-hidden /> {e.tempoMin} min</Selo><Selo><ShoppingBag className="ico" aria-hidden /> {e.itens.length} item(ns)</Selo></div>
      <Botao bloco carregando={aceitando} onClick={aoAceitar}><Check className="ico" aria-hidden /> ACEITAR CORRIDA</Botao>
    </Cartao>
  );
}

function useCorridas(ctx: Ctx) {
  const online = ctx.perfil?.status === 'online';
  const req = useAsync(s => (online ? svc.entregasDisponiveis(s) : Promise.resolve([] as Entrega[])), [online], [] as Entrega[]);
  const [aceitando, setAceitando] = useState<string | null>(null); const [erro, setErro] = useState<string | null>(null);
  const aceitar = async (e: Entrega) => {
    setAceitando(e.id); setErro(null);
    try { ctx.setEntregaAtiva(await svc.aceitarEntrega(e.id)); ctx.ir('entrega-ativa'); }
    catch (x) { setErro(mensagemDeErro(x)); req.recarregar(); }
    finally { setAceitando(null); }
  };
  return { ...req, online, aceitando, aceitar, erroAceite: erro };
}

export function Home(ctx: Ctx) {
  const { perfil, setPerfil } = ctx;
  const c = useCorridas(ctx);
  const ganhos = useAsync<ResumoGanhos | null>(s => svc.resumoGanhos(s), [], null);
  const [erro, setErro] = useState<string | null>(null);
  const alternar = async () => {
    if (!perfil || perfil.cadastroStatus !== 'aprovado') return;
    const novo = perfil.status === 'online' ? 'offline' : 'online'; setErro(null);
    try { await svc.alterarStatus(novo); setPerfil({ ...perfil, status: novo }); } catch (e) { setErro(mensagemDeErro(e)); }
  };
  const g = ganhos.data;
  return (
    <div className="flex flex-col bg-white min-h-screen pb-24 fade-in">
      <div className="px-5 pt-6 pb-3 flex items-center justify-between"><div className="flex items-center gap-3"><Avatar nome={perfil?.nome ?? '?'} foto={perfil?.fotoUrl} tamanho={44} />
        <div><p className="text-xs text-gray-400">Olá,</p><p className="font-bold text-gray-800">{perfil?.nome.split(' ')[0] ?? 'entregador'}</p></div></div>
        <button onClick={() => ctx.ir('suporte')} aria-label="Ajuda" className="w-10 h-10 rounded-full bg-gray-100"><CircleHelp className="ico" aria-hidden /></button></div>
      <div className="px-5 space-y-4">
        {c.semApi && <AvisoSemApi />}<AlertaErro mensagem={erro ?? c.erroAceite} />
        {perfil && perfil.cadastroStatus !== 'aprovado' ? (
          <Cartao className="p-4 text-sm"><p className="font-semibold text-gray-800">Cadastro {perfil.cadastroStatus === 'reprovado' ? 'reprovado' : 'em análise'}</p><Botao pequeno className="mt-2" onClick={() => ctx.ir('cadastro-analise')}>Ver detalhes</Botao></Cartao>
        ) : (
          <Cartao className="p-4 flex items-center justify-between"><div><p className="font-bold text-gray-800"><span className="inline-flex items-center gap-2"><span className={c.online ? 'w-2.5 h-2.5 rounded-full bg-[#22A06B] ring-4 ring-[#22A06B]/20' : 'w-2.5 h-2.5 rounded-full bg-[#A0AEC0]'} />{c.online ? 'Você está online' : 'Você está offline'}</span></p><p className="text-xs text-gray-500 mt-0.5">{c.online ? 'Aguardando corridas na sua região' : 'Ligue para receber corridas'}</p></div>
            <Interruptor rotulo="Ficar online" ligado={c.online} onChange={alternar} /></Cartao>)}
        <div className="grid grid-cols-3 gap-3">
          <Indicador icone={Wallet} rotulo="Hoje" valor={g ? moeda(g.ganhosHoje) : '—'} /><Indicador icone={Package} rotulo="Entregas" valor={perfil ? numero(perfil.totalEntregas) : '—'} />
          <Indicador icone={Star} rotulo="Avaliação" valor={perfil?.avaliacao != null ? perfil.avaliacao.toFixed(1).replace('.', ',') : '—'} /></div>
        {ctx.entregaAtiva && <button onClick={() => ctx.ir('entrega-ativa')} className="w-full text-left bg-red-500 rounded-2xl p-4 shadow-lg text-white"><p className="font-bold text-sm"><Bike className="ico" aria-hidden /> Entrega em andamento</p><p className="text-xs text-white/90 mt-1">{ctx.entregaAtiva.restaurante} <ArrowRight className="ico" aria-hidden /> {ctx.entregaAtiva.cliente}</p></button>}
        {c.online && <Carga carregando={c.carregando} erro={c.erro} onTentar={c.recarregar} vazio={c.data.length === 0 && !ctx.entregaAtiva} iconeVazio={Radar} tituloVazio="Aguardando corridas…" textoVazio="Novas corridas aparecem aqui automaticamente.">
          <div className="space-y-3">{c.data.map(e => <CartaoCorrida key={e.id} e={e} aceitando={c.aceitando === e.id} aoAceitar={() => c.aceitar(e)} />)}</div></Carga>}
        {!c.online && perfil?.cadastroStatus === 'aprovado' && <p className="text-center text-sm text-gray-400 py-8"><Moon className="ico" aria-hidden /> Fique online para ver corridas.</p>}
        {g && <Cartao className="p-4"><h3 className="font-bold text-gray-800 mb-3"><ChartColumn className="ico" aria-hidden /> Esta semana</h3><div className="grid grid-cols-2 gap-3">
          <div className="bg-green-50 rounded-xl p-3"><p className="text-xs text-gray-500">Ganhos</p><p className="font-black text-green-600">{moeda(g.ganhosSemana)}</p></div>
          <div className="bg-gray-50 rounded-xl p-3"><p className="text-xs text-gray-500">Saldo disponível</p><p className="font-black text-gray-800">{moeda(g.saldoDisponivel)}</p></div></div></Cartao>}
      </div>
      <BarraInferior ativa="home" ir={ctx.ir} emEntrega={!!ctx.entregaAtiva} />
    </div>
  );
}

export function Corridas(ctx: Ctx) {
  const c = useCorridas(ctx);
  return (
    <Pagina ativa="corridas" ctx={ctx} titulo="Corridas disponíveis">
      <AlertaErro mensagem={c.erroAceite} />
      {ctx.entregaAtiva && <Botao bloco onClick={() => ctx.ir('entrega-ativa')}><Bike className="ico" aria-hidden /> Voltar à entrega ativa</Botao>}
      {!c.online ? <p className="text-center text-sm text-gray-400 py-10">Fique online no Início para ver corridas.</p> :
        <Carga carregando={c.carregando} erro={c.erro} onTentar={c.recarregar} vazio={c.data.length === 0} iconeVazio={Bike} tituloVazio="Nenhuma corrida disponível" textoVazio="Continue online e aguarde.">
          <div className="space-y-3">{c.data.map(e => <CartaoCorrida key={e.id} e={e} aceitando={c.aceitando === e.id} aoAceitar={() => c.aceitar(e)} />)}</div></Carga>}
    </Pagina>
  );
}

const fluxo: { de: EntregaStatus; para: EntregaStatus; botao: string; texto: string }[] = [
  { de: 'aceita', para: 'coletando', botao: 'CHEGUEI NO RESTAURANTE', texto: 'Vá até o restaurante' },
  { de: 'coletando', para: 'entregando', botao: 'SAÍ PARA ENTREGA', texto: 'Aguarde o pedido ficar pronto e confira os itens' },
  { de: 'entregando', para: 'concluida', botao: 'CONFIRMAR ENTREGA', texto: 'A caminho do cliente' },
];

export function EntregaAtiva({ entregaAtiva: e, setEntregaAtiva, ir, perfil, recarregarPerfil }: Ctx) {
  const [codigo, setCodigo] = useState(''); const [erro, setErro] = useState<string | null>(null); const [ocupado, setOcupado] = useState(false);
  const [cancelando, setCancelando] = useState(false); const [concluida, setConcluida] = useState<Entrega | null>(null);
  if (!e && !concluida) { return <div className="min-h-screen bg-white"><CabecalhoTela titulo="Entrega ativa" aoVoltar={() => ir('home')} /><p className="text-center text-gray-400 py-16 text-sm">Nenhuma entrega em andamento.</p></div>; }
  if (concluida) return (
    <div className="flex flex-col min-h-screen bg-white items-center justify-center px-6 fade-in"><Tile icone={PartyPopper} tamanho={80} className="rounded-[28px] mb-4" /><h2 className="text-2xl font-bold text-gray-800">Entrega concluída!</h2>
      <p className="text-gray-500 text-sm mt-2">Você ganhou <b className="text-green-600">{moeda(concluida.valor + concluida.gorjeta)}</b></p>
      <Botao bloco className="mt-8" onClick={() => { setConcluida(null); recarregarPerfil(); ir('home'); }}>VOLTAR AO INÍCIO</Botao></div>);
  const atual = e!; const passo = fluxo.find(f => f.de === atual.status) ?? fluxo[0]; const ultimo = passo.para === 'concluida';
  const avancar = async () => {
    setErro(null);
    if (ultimo && !/^\d{5}$/.test(codigo)) { setErro('Peça ao cliente o código de 5 dígitos.'); return; }
    setOcupado(true);
    try {
      if (ultimo) { const fim = await svc.concluirEntrega(atual.id, codigo); setConcluida(fim); setEntregaAtiva(null); }
      else setEntregaAtiva(await svc.avancarEntrega(atual.id, passo.para));
    } catch (x) { setErro(mensagemDeErro(x)); } finally { setOcupado(false); }
  };
  const cancelar = async () => { setOcupado(true); try { await svc.cancelarEntrega(atual.id, 'Cancelada pelo entregador'); setEntregaAtiva(null); ir('home'); } catch (x) { setErro(mensagemDeErro(x)); setCancelando(false); } finally { setOcupado(false); } };
  const mapa = (end: string) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(end)}`;
  void perfil;
  return (
    <div className="flex flex-col bg-white min-h-screen fade-in"><CabecalhoTela titulo="Entrega ativa" aoVoltar={() => ir('home')} direita={<Selo tom="azul">#{atual.codigo}</Selo>} />
      <div className="px-5 space-y-3 flex-1">
        <Cartao className="p-4 space-y-3">
          <div className="flex items-center gap-3"><div className="w-10 h-10 rounded-xl bg-red-50 flex items-center justify-center text-xl"><Store className="ico" aria-hidden /></div><div className="flex-1"><p className="font-bold text-sm text-gray-800">{atual.restaurante}</p><p className="text-xs text-gray-500">{atual.endRestaurante}</p></div>
            <a href={mapa(atual.endRestaurante)} target="_blank" rel="noreferrer" className="text-xs text-red-500 font-semibold">Rota</a></div>
          <div className="border-t border-gray-100 pt-3 flex items-center gap-3"><div className="w-10 h-10 rounded-xl bg-green-50 flex items-center justify-center text-xl"><House className="ico" aria-hidden /></div><div className="flex-1"><p className="font-bold text-sm text-gray-800">{atual.cliente}</p><p className="text-xs text-gray-500">{atual.endCliente}</p></div>
            <a href={mapa(atual.endCliente)} target="_blank" rel="noreferrer" className="text-xs text-red-500 font-semibold">Rota</a></div></Cartao>
        <Cartao className="p-4"><p className="text-xs font-semibold text-gray-500 mb-1">Itens</p>{atual.itens.map((i, k) => <p key={k} className="text-sm text-gray-700">• {i}</p>)}</Cartao>
        <div className="grid grid-cols-2 gap-3"><Indicador rotulo="Valor da entrega" valor={moeda(atual.valor)} />{atual.gorjeta > 0 && <Indicador rotulo="Gorjeta" valor={moeda(atual.gorjeta)} />}</div>
        <p className="text-sm text-center text-gray-500">{passo.texto}</p>
        {ultimo && <Campo rotulo="Código de confirmação do cliente" inputMode="numeric" value={codigo} onChange={setCodigo} mascara={x => x.replace(/\D/g, '').slice(0, 5)} placeholder="Peça o código ao cliente" />}
        <AlertaErro mensagem={erro} /></div>
      <div className="px-5 pb-8 pt-4 flex flex-col gap-2"><Botao bloco carregando={ocupado} onClick={avancar}>{passo.botao}</Botao>
        {atual.status !== 'entregando' && <Botao bloco variante="perigo" onClick={() => setCancelando(true)}>Cancelar corrida</Botao>}</div>
      {cancelando && <Confirmacao titulo="Cancelar corrida" mensagem="Cancelamentos frequentes podem afetar sua avaliação. Deseja cancelar?" rotuloConfirmar="Cancelar corrida" carregando={ocupado} onCancelar={() => setCancelando(false)} onConfirmar={cancelar} />}
    </div>
  );
}

export function Historico(ctx: Ctx) {
  const req = useAsync(s => svc.historicoEntregas(s), [], [] as Entrega[]);
  return (
    <Pagina ativa="historico" ctx={ctx} titulo="Histórico">
      {req.semApi && <AvisoSemApi />}
      <Carga carregando={req.carregando} erro={req.erro} onTentar={req.recarregar} vazio={req.data.length === 0} iconeVazio={ClipboardList} tituloVazio="Nenhuma entrega ainda" textoVazio="Suas entregas concluídas aparecerão aqui.">
        <div className="space-y-3">{req.data.map(e => (
          <Cartao key={e.id} className="p-4"><div className="flex justify-between gap-3"><div><p className="font-bold text-sm text-gray-800">{e.restaurante}</p><p className="text-xs text-gray-500"><ArrowRight className="ico" aria-hidden /> {e.cliente}</p><p className="text-xs text-gray-400 mt-1">{dataHora(e.criadoEm)} · {numero(e.distanciaKm)} km</p></div>
            <div className="text-right"><p className={`font-black ${e.status === 'cancelada' ? 'text-gray-400 line-through' : 'text-green-600'}`}>{moeda(e.valor + e.gorjeta)}</p><Selo tom={e.status === 'concluida' ? 'verde' : 'vermelho'}>{e.status === 'concluida' ? 'Concluída' : 'Cancelada'}</Selo></div></div></Cartao>))}</div>
      </Carga>
    </Pagina>
  );
}

export function Ganhos(ctx: Ctx) {
  const req = useAsync<ResumoGanhos | null>(s => svc.resumoGanhos(s), [], null);
  const [ocupado, setOcupado] = useState(false); const [msg, setMsg] = useState<string | null>(null); const [erro, setErro] = useState<string | null>(null);
  const g = req.data; const max = Math.max(1, ...(g?.porDia.map(d => d.valor) ?? [1]));
  const sacar = async () => { setOcupado(true); setErro(null); setMsg(null); try { await svc.solicitarSaque(); setMsg('Saque solicitado. O valor cai na sua conta cadastrada.'); req.recarregar(); } catch (e) { setErro(mensagemDeErro(e)); } finally { setOcupado(false); } };
  return (
    <Pagina ativa="ganhos" ctx={ctx} titulo="Ganhos">
      {req.semApi && <AvisoSemApi />}
      <Carga carregando={req.carregando} erro={req.erro} onTentar={req.recarregar} vazio={!g} iconeVazio={Wallet} tituloVazio="Sem ganhos registrados">
        {g && <>
          <Cartao className="p-5 text-center"><p className="text-xs text-gray-500">Saldo disponível</p><p className="text-3xl font-black text-green-600">{moeda(g.saldoDisponivel)}</p>
            <Botao className="mt-3" bloco disabled={g.saldoDisponivel <= 0} carregando={ocupado} onClick={sacar}>SOLICITAR SAQUE</Botao></Cartao>
          <AlertaErro mensagem={erro} /><AlertaSucesso mensagem={msg} />
          <div className="grid grid-cols-3 gap-3"><Indicador rotulo="Hoje" valor={moeda(g.ganhosHoje)} /><Indicador rotulo="Semana" valor={moeda(g.ganhosSemana)} /><Indicador rotulo="Mês" valor={moeda(g.ganhosMes)} /></div>
          <Cartao className="p-4"><h3 className="font-bold text-gray-800 mb-3">Últimos dias</h3>{g.porDia.length === 0 ? <p className="text-sm text-gray-400 text-center py-4">Sem ganhos no período.</p> :
            <div className="flex items-end gap-2 h-28">{g.porDia.map(d => <div key={d.dia} className="flex-1 flex flex-col items-center gap-1"><div className="w-full bg-red-400 rounded-t" style={{ height: `${(d.valor / max) * 100}%` }} title={moeda(d.valor)} /><span className="text-[10px] text-gray-400">{d.dia}</span></div>)}</div>}</Cartao>
          <Cartao className="p-4"><h3 className="font-bold text-gray-800 mb-2">Repasses</h3>{g.ultimosRepasses.length === 0 ? <p className="text-sm text-gray-400">Nenhum repasse ainda.</p> : g.ultimosRepasses.map(r => <div key={r.id} className="flex justify-between text-sm py-2 border-b border-gray-50 last:border-0"><span className="text-gray-500">{dataHora(r.data)}</span><span className="font-bold">{moeda(r.valor)} <Selo tom={r.status === 'pago' ? 'verde' : 'amarelo'}>{r.status === 'pago' ? 'Pago' : r.status === 'agendado' ? 'Agendado' : 'Pendente'}</Selo></span></div>)}</Cartao>
        </>}
      </Carga>
    </Pagina>
  );
}

export function Perfil(ctx: Ctx) {
  const { perfil, setPerfil } = ctx; const [erro, setErro] = useState<string | null>(null); const [saindo, setSaindo] = useState(false);
  const trocar = async (x: string) => { if (!perfil) return; setErro(null); try { await svc.atualizarVeiculo(x); setPerfil({ ...perfil, veiculo: x as Veiculo }); } catch (e) { setErro(mensagemDeErro(e)); } };
  return (
    <Pagina ativa="perfil" ctx={ctx} titulo="Perfil">
      {!perfil ? <p className="text-center text-gray-400 py-10 text-sm">Perfil indisponível.</p> : <>
        <div className="flex flex-col items-center py-2"><Avatar nome={perfil.nome} foto={perfil.fotoUrl} tamanho={88} /><h3 className="font-bold text-xl text-gray-800 mt-3">{perfil.nome}</h3><div className="mt-1"><Estrelas nota={perfil.avaliacao} /></div></div>
        <Cartao className="p-4 space-y-2 text-sm">{([['CPF', mascaraCPF(perfil.cpf)], ['Celular', mascaraTelefone(perfil.telefone)], ['E-mail', perfil.email], ['Região', perfil.regiao], ['Conta', perfil.banco ? `${perfil.banco} · Ag. ${perfil.agencia} · ${perfil.conta}-${perfil.digitoConta}` : 'Não cadastrada']] as const).map(([k, val]) => <div key={k} className="flex justify-between gap-4"><span className="text-gray-500">{k}</span><span className="font-medium text-gray-800 text-right break-all">{val}</span></div>)}</Cartao>
        <Seletor rotulo="Veículo de entrega" value={perfil.veiculo} onChange={trocar} opcoes={Object.entries(rotuloVeiculo).map(([valor, rotulo]) => ({ valor, rotulo }))} />
        <AlertaErro mensagem={erro} />
        <Botao bloco variante="contorno" onClick={() => ctx.ir('suporte')}><MessageCircle className="ico" aria-hidden /> Suporte</Botao>
        <Botao bloco variante="perigo" carregando={saindo} onClick={async () => { setSaindo(true); await ctx.sairDaConta(); }}><LogOut className="ico" aria-hidden /> Sair da conta</Botao></>}
    </Pagina>
  );
}

export function Suporte({ ir }: Ctx) {
  const f = useFormulario({ assunto: '', mensagem: '' }, { assunto: [v.obrigatorio('Escolha um assunto')], mensagem: [v.min(10, 'Descreva melhor (mínimo de 10 caracteres)'), v.max(1000)] });
  const [ok, setOk] = useState(false);
  const enviar = async () => { if (await f.enviar(async d => { await svc.enviarSuporte({ assunto: d.assunto, mensagem: d.mensagem.trim() }); })) setOk(true); };
  return (
    <div className="flex flex-col bg-white min-h-screen fade-in"><CabecalhoTela titulo="Suporte" aoVoltar={() => ir('home')} />
      <div className="px-5 space-y-4 flex-1">
        {ok ? <div className="text-center py-12"><Tile icone={CircleCheck} tamanho={80} className="rounded-[28px] mb-4" /><p className="font-semibold text-gray-800">Mensagem enviada!</p><p className="text-sm text-gray-500 mt-1">Responderemos pelo seu e-mail cadastrado.</p></div> : <>
          <Seletor rotulo="Assunto" value={f.valores.assunto} onChange={x => f.definir('assunto', x)} erro={f.erros.assunto} placeholder="Selecione" opcoes={['Pagamento e repasse', 'Problema com uma entrega', 'Cadastro e documentos', 'Problema no aplicativo', 'Outro'].map(x => ({ valor: x, rotulo: x }))} />
          <AreaTexto rotulo="Mensagem" rows={6} value={f.valores.mensagem} onChange={x => f.definir('mensagem', x)} erro={f.erros.mensagem} maxLength={1000} />
          <AlertaErro mensagem={f.erroGeral} /><Botao bloco carregando={f.enviando} onClick={enviar}>ENVIAR</Botao></>}
      </div></div>
  );
}

export function ReenviarDocs({ ir, recarregarPerfil }: Ctx) {
  const [feitos, setFeitos] = useState<Record<string, boolean>>({});
  const item = (tipo: 'doc_frente' | 'doc_verso' | 'selfie', rotulo: string, camera: 'environment' | 'user') => (
    <EnvioFoto rotulo={rotulo} camera={camera} enviar={arq => svc.reenviarDocumento(tipo, arq)} aoEnviado={() => setFeitos(a => ({ ...a, [tipo]: true }))} />);
  return (
    <div className="flex flex-col bg-white min-h-screen fade-in"><CabecalhoCadastro aoVoltar={() => ir('cadastro-analise')} titulo="Reenviar documentos" />
      <div className="px-5 py-4 space-y-4 flex-1"><p className="text-sm text-gray-500">Envie novamente apenas os arquivos que foram recusados.</p>
        {item('doc_frente', 'Documento — frente', 'environment')}{item('doc_verso', 'Documento — verso', 'environment')}{item('selfie', 'Selfie', 'user')}</div>
      <div className="px-5 pb-8"><Botao bloco disabled={Object.keys(feitos).length === 0} onClick={() => { recarregarPerfil(); ir('cadastro-analise'); }}>CONCLUIR REENVIO</Botao></div></div>
  );
}
