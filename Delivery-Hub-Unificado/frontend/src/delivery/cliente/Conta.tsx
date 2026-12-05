import { Bike, Check, ChevronRight, CreditCard, Gift, KeyRound, LogOut, MapPin, MessageCircle, Package, Phone, ReceiptText, SendHorizontal, ShoppingBag, Star, TicketPercent, Users } from 'lucide-react';
import { Tile } from '../ui';
import { IconeComida } from '../ui';
import { type Icone } from '../ui';
import { useEffect, useRef, useState } from 'react';
import { Estado } from './estado';
import BarraInferior from './BarraInferior';
import * as svc from '../services/cliente';
import { useAsync } from '../lib/useAsync';
import { mensagemDeErro } from '../lib/api';
import { dataCurta, horaCurta, moeda } from '../lib/format';
import { rotuloStatusPedido, tomStatusPedido } from '../lib/rotulos';
import { Acompanhamento, MensagemChat, ResumoPedidoCliente } from '../types/dominio';
import { AlertaErro, AlertaSucesso, AreaTexto, Avatar, AvisoSemApi, Botao, CabecalhoTela, Carga, Cartao, Chip, EstadoVazio, Selo } from '../ui';

/* ── Acompanhar pedido (atualiza sozinho a cada 15 s) ───────── */
export function Acompanhar({ pedidoId, ir }: Estado) {
  const [tick, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick(x => x + 1), 15000); return () => clearInterval(t); }, []);
  const req = useAsync<Acompanhamento | null>(s => (pedidoId ? svc.acompanharPedido(pedidoId, s) : Promise.resolve(null)), [pedidoId, tick], null);
  const a = req.data;
  return (
    <div className="flex flex-col bg-white min-h-screen pb-20 fade-in"><CabecalhoTela titulo="Acompanhar pedido" aoVoltar={() => ir('pedidos')} />
      <div className="px-5"><Carga carregando={req.carregando && !a} erro={req.erro} onTentar={req.recarregar} vazio={!a} iconeVazio={Bike} tituloVazio="Nenhum pedido para acompanhar">{a && <>
        <div className="text-center py-6"><Tile icone={Bike} tamanho={104} className="rounded-[34px] mb-4" />
          {a.previsaoMin != null && a.status !== 'entregue' && <><h2 className="text-4xl font-black text-gray-800">{a.previsaoMin} min</h2><p className="text-xs text-gray-500 uppercase tracking-widest">Previsão de entrega</p></>}
          <div className="mt-2"><Selo tom={tomStatusPedido[a.status]}>{rotuloStatusPedido[a.status]}</Selo></div><p className="text-xs text-gray-400 mt-1">Pedido #{a.codigo}</p></div>
        {a.codigoEntrega && <div className="mb-6 rounded-[28px] p-5 text-white text-center relative overflow-hidden" style={{ background: 'linear-gradient(135deg,#0B1F38,#102D50 55%,#174B7A)' }} aria-live="polite">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9CCCF2] inline-flex items-center gap-1.5"><KeyRound size={13} strokeWidth={2} /> Código de entrega</p>
          <div className="flex justify-center gap-2 mt-3">{a.codigoEntrega.split('').map((d, k) => <span key={k} className="w-12 h-14 rounded-2xl bg-white text-[#102D50] font-display font-extrabold text-3xl flex items-center justify-center shadow-[0_10px_20px_-12px_rgba(0,0,0,0.6)]">{d}</span>)}</div>
          <p className="text-xs text-white/70 mt-3">Informe ao entregador somente quando receber o pedido.</p>
        </div>}
        <div className="relative pl-1"><div className="absolute left-4 top-3 bottom-3 w-0.5 bg-gray-200" />{a.etapas.map((s, i) => <div key={i} className="flex items-start gap-4 mb-5 relative"><div className={`w-6 h-6 rounded-full flex items-center justify-center z-10 text-white text-xs ${s.concluida ? 'bg-red-500' : 'bg-gray-200'}`}>{s.concluida && <Check className="ico" aria-hidden />}</div><p className={`text-sm ${s.concluida ? 'text-red-500 font-semibold' : 'text-gray-400'}`}>{s.rotulo}</p></div>)}</div>
        {a.entregador && <Cartao className="p-4 flex items-center justify-between"><div className="flex items-center gap-3"><Avatar nome={a.entregador.nome} foto={a.entregador.fotoUrl} tamanho={48} /><div><p className="font-bold text-gray-800">{a.entregador.nome}</p><p className="text-xs text-gray-500">Entregador</p></div></div>
          <div className="flex gap-2"><a href={`tel:${a.entregador.telefone}`} aria-label="Ligar" className="w-10 h-10 rounded-full border border-gray-200 flex items-center justify-center"><Phone className="ico" aria-hidden /></a><button aria-label="Conversar" onClick={() => ir('chat')} className="w-10 h-10 rounded-full border border-gray-200"><MessageCircle className="ico" aria-hidden /></button></div></Cartao>}
        {a.status === 'entregue' && <Botao bloco className="mt-4" onClick={() => ir('avaliar')}>AVALIAR PEDIDO</Botao>}</>}</Carga></div>
      <BarraInferior ativa="pedidos" ir={ir} /></div>
  );
}

/* ── Chat com entregador ─────────────────────────────────────── */
export function Chat({ pedidoId, ir }: Estado) {
  const req = useAsync(s => (pedidoId ? svc.mensagensChat(pedidoId, s) : Promise.resolve([] as MensagemChat[])), [pedidoId], [] as MensagemChat[]);
  const [texto, setTexto] = useState(''); const [erro, setErro] = useState<string | null>(null); const fim = useRef<HTMLDivElement>(null);
  useEffect(() => { const t = setInterval(req.recarregar, 8000); return () => clearInterval(t); }, [req.recarregar]);
  useEffect(() => { fim.current?.scrollIntoView({ behavior: 'smooth' }); }, [req.data.length]);
  const enviar = async () => {
    const t = texto.trim(); if (!t || !pedidoId) return; setErro(null);
    try { const m = await svc.enviarMensagemChat(pedidoId, t); req.setData([...req.data, m]); setTexto(''); } catch (e) { setErro(mensagemDeErro(e)); }
  };
  return (
    <div className="flex flex-col bg-white min-h-screen fade-in"><CabecalhoTela titulo="Conversa com o entregador" aoVoltar={() => ir('acompanhar')} />
      <div className="flex-1 px-5 py-2 overflow-y-auto flex flex-col gap-3 scrollable">
        {req.data.length === 0 && !req.carregando && <EstadoVazio icone={MessageCircle} titulo="Nenhuma mensagem" texto="Envie uma mensagem ao entregador." />}
        {req.data.map(m => <div key={m.id} className={`flex ${m.de === 'cliente' ? 'justify-end' : ''}`}><div className={`px-4 py-2.5 rounded-2xl max-w-[75%] text-sm ${m.de === 'cliente' ? 'bg-red-500 text-white rounded-br-sm' : 'bg-gray-100 text-gray-800 rounded-bl-sm'}`}>{m.texto}<p className={`text-[10px] mt-1 ${m.de === 'cliente' ? 'text-red-100' : 'text-gray-400'}`}>{horaCurta(m.criadoEm)}</p></div></div>)}<div ref={fim} /></div>
      <div className="px-5 py-3 border-t border-gray-100"><AlertaErro mensagem={erro} /><form className="flex gap-2 mt-1" onSubmit={ev => { ev.preventDefault(); void enviar(); }}>
        <input value={texto} onChange={e => setTexto(e.target.value)} maxLength={300} placeholder="Escreva uma mensagem" className="flex-1 border border-gray-200 bg-gray-50 rounded-xl px-4 py-3 text-sm outline-none focus:border-red-400" /><Botao type="submit" disabled={!texto.trim()}><SendHorizontal className="ico" aria-hidden /></Botao></form></div></div>
  );
}

/* ── Perfil ──────────────────────────────────────────────────── */
export function Perfil({ ir, sair }: Estado) {
  const req = useAsync(s => svc.perfilCliente(s), [], null as Awaited<ReturnType<typeof svc.perfilCliente>> | null);
  const itens: [Icone, string, Estado['tela']][] = [[MapPin, 'Endereços', 'endereco'], [ReceiptText, 'Meus pedidos', 'pedidos'], [ShoppingBag, 'Sacola', 'carrinho'], [CreditCard, 'Formas de pagamento', 'cartao'], [Users, 'Indicar amigos', 'indicar'], [TicketPercent, 'Meus cupons', 'cupons']];
  return (
    <div className="flex flex-col bg-white min-h-screen pb-20 fade-in"><CabecalhoTela titulo="Perfil" aoVoltar={() => ir('inicio')} />
      {req.semApi && <div className="px-5 mb-3"><AvisoSemApi /></div>}
      <div className="flex flex-col items-center py-4"><Avatar nome={req.data?.nome ?? '?'} foto={req.data?.fotoUrl} tamanho={88} /><h3 className="font-bold text-xl text-gray-800 mt-3">{req.data?.nome ?? '—'}</h3><p className="text-sm text-gray-500">{req.data?.email}</p></div>
      <div className="px-5">{itens.map(([i, r, t]) => <button key={r} onClick={() => ir(t)} className="w-full flex items-center justify-between py-4 border-b border-gray-100 hover:bg-gray-50"><span className="flex items-center gap-4"><Tile icone={i} tamanho={40} /><span className="font-medium text-gray-700">{r}</span></span><span className="text-gray-400"><ChevronRight className="ico" aria-hidden /></span></button>)}
        <button onClick={() => void sair()} className="flex items-center gap-4 py-4 text-red-500 mt-2"><span className="text-xl"><LogOut className="ico" aria-hidden /></span><span className="font-medium">Sair</span></button></div>
      <BarraInferior ativa="perfil" ir={ir} /></div>
  );
}

/* ── Meus pedidos ────────────────────────────────────────────── */
const abas = [['todos', 'Todos'], ['ativos', 'Ativos'], ['concluidos', 'Concluídos'], ['cancelados', 'Cancelados']] as const;
export function Pedidos({ ir, setPedidoId, setCarrinho, abrirLoja }: Estado) {
  const req = useAsync(s => svc.meusPedidos(s), [], [] as ResumoPedidoCliente[]);
  const [aba, setAba] = useState<(typeof abas)[number][0]>('todos'); const [erro, setErro] = useState<string | null>(null);
  const lista = req.data.filter(p => aba === 'todos' || (aba === 'ativos' && !['entregue', 'cancelado'].includes(p.status)) || (aba === 'concluidos' && p.status === 'entregue') || (aba === 'cancelados' && p.status === 'cancelado'));
  const refazer = async (p: ResumoPedidoCliente) => { setErro(null); try { const itens = await svc.refazerPedido(p.id); setCarrinho(itens); if (itens[0]) abrirLoja(itens[0].lojaId); ir('carrinho'); } catch (e) { setErro(mensagemDeErro(e)); } };
  return (
    <div className="flex flex-col bg-white min-h-screen pb-20 fade-in"><div className="px-5 pt-6 pb-4"><h2 className="font-bold text-xl text-gray-800">Meus pedidos</h2></div>
      <div className="px-5 mb-4 flex gap-2 overflow-x-auto scrollable">{abas.map(([k, r]) => <Chip key={k} ativo={aba === k} onClick={() => setAba(k)}>{r}</Chip>)}</div>
      <div className="px-5 flex flex-col gap-4">{req.semApi && <AvisoSemApi />}<AlertaErro mensagem={erro} />
        <Carga carregando={req.carregando} erro={req.erro} onTentar={req.recarregar} vazio={lista.length === 0} iconeVazio={Package} tituloVazio="Nenhum pedido por aqui" textoVazio="Seus pedidos aparecerão aqui.">
          {lista.map(p => <Cartao key={p.id} className="p-4"><button className="w-full text-left" onClick={() => { setPedidoId(p.id); ir('acompanhar'); }}><div className="flex items-start gap-3"><div className="w-14 h-14 rounded-[18px] bg-[#DCEEFF] text-[#102D50] flex items-center justify-center flex-shrink-0"><IconeComida chave={p.lojaIcone} nome={p.lojaNome} size={26} /></div>
            <div className="flex-1 min-w-0"><div className="flex justify-between gap-2"><p className="font-bold text-sm text-gray-800 truncate">{p.lojaNome}</p><Selo tom={tomStatusPedido[p.status]}>{rotuloStatusPedido[p.status]}</Selo></div><p className="text-xs text-gray-500 mt-0.5 truncate">{p.itensResumo}</p><p className="text-xs text-gray-400">#{p.codigo} · {dataCurta(p.criadoEm)}</p></div></div></button>
            <div className="flex items-center justify-between mt-3"><span className="font-bold text-gray-800">{moeda(p.total)}</span><div className="flex gap-2">{p.status === 'entregue' && !p.avaliado && <Botao pequeno variante="contorno" onClick={() => { setPedidoId(p.id); ir('avaliar'); }}>Avaliar</Botao>}<Botao pequeno onClick={() => refazer(p)}>Pedir de novo</Botao></div></div></Cartao>)}</Carga></div>
      <BarraInferior ativa="pedidos" ir={ir} /></div>
  );
}

/* ── Avaliar ─────────────────────────────────────────────────── */
export function Avaliar({ pedidoId, ir }: Estado) {
  const [nota, setNota] = useState(0); const [texto, setTexto] = useState(''); const [erro, setErro] = useState<string | null>(null); const [ocupado, setOcupado] = useState(false); const [ok, setOk] = useState(false);
  const enviar = async () => {
    if (nota < 1) { setErro('Escolha uma nota de 1 a 5.'); return; } if (texto.trim().length > 0 && texto.trim().length < 5) { setErro('Se for comentar, escreva ao menos 5 caracteres.'); return; }
    if (!pedidoId) return; setOcupado(true); setErro(null);
    try { await svc.avaliarPedido(pedidoId, { nota, comentario: texto.trim() }); setOk(true); setTimeout(() => ir('pedidos'), 1200); } catch (e) { setErro(mensagemDeErro(e)); } finally { setOcupado(false); }
  };
  const rotulos = ['', 'Muito ruim', 'Ruim', 'Regular', 'Bom', 'Excelente'];
  return (
    <div className="flex flex-col bg-white min-h-screen pb-8 fade-in"><CabecalhoTela titulo="Avaliar pedido" aoVoltar={() => ir('pedidos')} />
      <div className="px-5 space-y-4"><p className="text-sm font-semibold text-gray-700 text-center">Como foi o seu pedido?</p><p className="text-xs text-gray-400 text-center -mt-2 h-4">{rotulos[nota]}</p>
        <div className="flex justify-center gap-2">{[1, 2, 3, 4, 5].map(n => <button key={n} aria-label={`${n} estrela${n > 1 ? 's' : ''}`} onClick={() => { setNota(n); setErro(null); }} className="text-4xl">{n <= nota ? <Star size={34} strokeWidth={1.5} className="fill-[#58A9E8] text-[#58A9E8]" /> : <Star size={34} strokeWidth={1.5} className="text-[#BFDDF7]" />}</button>)}</div>
        <AreaTexto rotulo="Comentário (opcional)" rows={4} value={texto} onChange={setTexto} maxLength={500} placeholder="Conte como foi a comida e a entrega" />
        <AlertaErro mensagem={erro} /><AlertaSucesso mensagem={ok ? 'Avaliação enviada. Obrigado!' : null} /><Botao bloco carregando={ocupado} disabled={ok} onClick={enviar}>ENVIAR AVALIAÇÃO</Botao></div></div>
  );
}

/* ── Indicar amigos ──────────────────────────────────────────── */
export function Indicar({ ir }: Estado) {
  const req = useAsync(s => svc.linkIndicacao(s), [], null as { link: string; beneficio: string } | null); const [copiado, setCopiado] = useState(false);
  return (
    <div className="flex flex-col bg-white min-h-screen px-6 py-2 fade-in"><CabecalhoTela titulo="Indicar amigos" aoVoltar={() => ir('perfil')} />
      <Carga carregando={req.carregando} erro={req.erro} onTentar={req.recarregar} vazio={!req.data} iconeVazio={Gift} tituloVazio="Indicação indisponível" textoVazio={req.semApi ? 'A API ainda não está configurada.' : 'O programa de indicação não está ativo para sua conta.'}>{req.data && <div className="space-y-4 text-center">
        <Tile icone={Gift} tom="escuro" tamanho={88} className="rounded-[28px] shadow-[0_20px_40px_-18px_rgba(16,45,80,0.8)]" /><h2 className="text-xl font-bold text-gray-800">Indique um amigo</h2><p className="text-sm text-gray-500">{req.data.beneficio}</p>
        <div className="border border-gray-200 bg-gray-50 rounded-xl px-4 py-3 text-sm text-gray-600 break-all">{req.data.link}</div>
        <Botao bloco onClick={async () => { try { if (navigator.share) await navigator.share({ url: req.data!.link }); else await navigator.clipboard.writeText(req.data!.link); setCopiado(true); } catch { /* cancelado */ } }}>{copiado ? 'LINK COPIADO' : 'COMPARTILHAR LINK'}</Botao></div>}</Carga></div>
  );
}

/* ── Cupons ──────────────────────────────────────────────────── */
export function Cupons({ ir }: Estado) {
  const req = useAsync(s => svc.meusCupons(s), [], [] as Awaited<ReturnType<typeof svc.meusCupons>>);
  return (
    <div className="flex flex-col bg-white min-h-screen pb-8 fade-in"><CabecalhoTela titulo="Meus cupons" aoVoltar={() => ir('perfil')} />
      <div className="px-5 flex flex-col gap-4">{req.semApi && <AvisoSemApi />}<Carga carregando={req.carregando} erro={req.erro} onTentar={req.recarregar} vazio={req.data.length === 0} iconeVazio={TicketPercent} tituloVazio="Você não tem cupons" textoVazio="Quando houver promoções para você, elas aparecem aqui.">
        {req.data.map(c => <div key={c.id} className="border border-dashed border-orange-300 rounded-2xl overflow-hidden shadow-sm flex"><div className="w-24 flex flex-col items-center justify-center py-5 px-2 text-white font-black text-sm text-center" style={{ background: 'linear-gradient(135deg,#287BB8,#174B7A)' }}>{c.tipo === 'percentual' ? `${c.valor}% OFF` : c.tipo === 'valor_fixo' ? `${moeda(c.valor)} OFF` : 'Frete grátis'}</div>
          <div className="flex-1 p-4"><p className="font-semibold text-sm text-gray-800">{c.titulo}</p><p className="text-xs text-gray-500">{c.descricao}</p><p className="text-xs text-gray-400 mt-1">Válido até {dataCurta(c.validoAte)}</p><div className="mt-2 inline-block border border-dashed border-orange-400 rounded-lg px-3 py-1 bg-orange-50 text-xs font-mono font-bold text-orange-600">{c.codigo}</div></div></div>)}</Carga></div></div>
  );
}
