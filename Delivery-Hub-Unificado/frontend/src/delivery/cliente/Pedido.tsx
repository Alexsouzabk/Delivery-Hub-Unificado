import { ArrowLeft, Banknote, ChevronDown, Clock3, CreditCard, HandCoins, MapPin, QrCode, Search, ShoppingBag, Sparkles, UtensilsCrossed } from 'lucide-react';
import { Tile } from '../ui';
import { IconeComida, type Icone } from '../ui';
import { useEffect, useMemo, useState } from 'react';
import { Estado } from './estado';
import BarraInferior from './BarraInferior';
import * as svc from '../services/cliente';
import { useAsync } from '../lib/useAsync';
import { useFormulario } from '../lib/useFormulario';
import { mensagemDeErro } from '../lib/api';
import { v } from '../lib/validators';
import { mascaraCartao, mascaraCEP, mascaraValidade, moeda, somenteDigitos } from '../lib/format';
import { UFS } from '../lib/referencias';
import { MetodoPagamento, Produto, RestauranteResumo } from '../types/dominio';
import { AlertaErro, AvisoSemApi, Botao, Campo, CabecalhoTela, Carga, Cartao, Chip, Confirmacao, Estrelas, EstadoVazio, Seletor, TituloSecao } from '../ui';
import { API_CONFIGURADA } from '../config';

/* ── Localização ─────────────────────────────────────────────── */
export function Localizacao({ ir }: Estado) {
  const [msg, setMsg] = useState<string | null>(null);
  const pedir = () => {
    if (!navigator.geolocation) { setMsg('Seu navegador não permite localização. Informe o endereço manualmente.'); return; }
    navigator.geolocation.getCurrentPosition(() => ir('endereco'), () => setMsg('Não foi possível acessar a localização. Informe o endereço manualmente.'), { timeout: 8000 });
  };
  return (
    <div className="flex flex-col min-h-screen bg-white px-6 py-10 fade-in justify-center text-center gap-5">
      <Tile icone={MapPin} tamanho={80} className="rounded-[28px] mb-4" /><h2 className="text-xl font-bold text-gray-800">Onde você quer receber?</h2>
      <p className="text-sm text-gray-500">Usamos sua localização apenas para mostrar restaurantes que entregam perto de você.</p>
      {msg && <p className="text-xs text-red-500">{msg}</p>}
      <Botao bloco variante="destaque" onClick={pedir}>USAR MINHA LOCALIZAÇÃO</Botao>
      <Botao bloco variante="contorno" onClick={() => ir('endereco')}>INFORMAR ENDEREÇO</Botao>
    </div>
  );
}

/* ── Endereço ────────────────────────────────────────────────── */
const apelidos = ['Casa', 'Trabalho', 'Hotel', 'Outro'] as const;
export function Endereco({ ir, setEndereco }: Estado) {
  const [apelido, setApelido] = useState<(typeof apelidos)[number]>('Casa'); const [buscando, setBuscando] = useState(false);
  const f = useFormulario({ cep: '', logradouro: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '', referencia: '' },
    { cep: [v.cep()], logradouro: [v.obrigatorio('Informe a rua')], numero: [v.obrigatorio('Informe o número')], bairro: [v.obrigatorio('Informe o bairro')], cidade: [v.obrigatorio('Informe a cidade')], uf: [v.obrigatorio('Selecione o estado')] });
  const buscar = async (cep: string) => {
    if (somenteDigitos(cep).length !== 8) return; setBuscando(true);
    try { const e = await svc.buscarCep(cep); f.setValores(a => ({ ...a, logradouro: e.logradouro ?? a.logradouro, bairro: e.bairro ?? a.bairro, cidade: e.cidade ?? a.cidade, uf: e.uf ?? a.uf })); } catch { /* preenchimento manual */ } finally { setBuscando(false); }
  };
  const salvar = async () => {
    const ok = await f.enviar(async d => {
      const novo = await svc.salvarEndereco({ apelido, cep: somenteDigitos(d.cep), logradouro: d.logradouro.trim(), numero: d.numero.trim(), complemento: d.complemento.trim(), bairro: d.bairro.trim(), cidade: d.cidade.trim(), uf: d.uf, referencia: d.referencia.trim() });
      setEndereco(novo);
    });
    if (ok) ir('inicio');
  };
  const E = f.erros as Record<string, string | undefined>; const val = f.valores; const set = (c: keyof typeof val) => (x: string) => f.definir(c, x);
  return (
    <div className="flex flex-col min-h-screen bg-white fade-in pb-8"><CabecalhoTela titulo="Endereço de entrega" aoVoltar={() => ir('inicio')} />
      <div className="px-5 space-y-4">
        {!API_CONFIGURADA && <AvisoSemApi />}
        <div><p className="text-sm text-gray-600 mb-2">Salvar como</p><div className="flex gap-2 flex-wrap">{apelidos.map(a => <Chip key={a} ativo={apelido === a} onClick={() => setApelido(a)}>{a}</Chip>)}</div></div>
        <Campo rotulo="CEP *" inputMode="numeric" value={val.cep} onChange={x => { set('cep')(x); void buscar(x); }} mascara={mascaraCEP} erro={E.cep} ajuda={buscando ? 'Buscando endereço…' : undefined} placeholder="00000-000" />
        <Campo rotulo="Rua *" value={val.logradouro} onChange={set('logradouro')} erro={E.logradouro} />
        <div className="grid grid-cols-2 gap-3"><Campo rotulo="Número *" value={val.numero} onChange={set('numero')} erro={E.numero} /><Campo rotulo="Complemento" value={val.complemento} onChange={set('complemento')} placeholder="Apto, bloco…" /></div>
        <Campo rotulo="Bairro *" value={val.bairro} onChange={set('bairro')} erro={E.bairro} />
        <div className="grid grid-cols-3 gap-3"><div className="col-span-2"><Campo rotulo="Cidade *" value={val.cidade} onChange={set('cidade')} erro={E.cidade} /></div><Seletor rotulo="UF *" value={val.uf} onChange={set('uf')} erro={E.uf} placeholder="UF" opcoes={UFS.map(u => ({ valor: u, rotulo: u }))} /></div>
        <Campo rotulo="Ponto de referência (opcional)" value={val.referencia} onChange={set('referencia')} />
        <AlertaErro mensagem={f.erroGeral} /><Botao bloco carregando={f.enviando} onClick={salvar}>SALVAR ENDEREÇO</Botao></div></div>
  );
}

/* ── Início ──────────────────────────────────────────────────── */
function CartaoRestaurante({ r, ir, abrir }: { r: RestauranteResumo; ir: Estado['ir']; abrir: Estado['abrirLoja'] }) {
  return (
    <button onClick={() => { abrir(r.id); ir('restaurante'); }} className="w-full text-left flex gap-2 items-center bg-white border border-[#E2EAF2] rounded-3xl overflow-hidden hover:border-[#BFDDF7] hover:shadow-[0_14px_30px_-20px_rgba(16,45,80,0.5)] transition">
      <div className="w-[88px] h-[88px] m-2 rounded-[20px] flex items-center justify-center bg-[#DCEEFF] text-[#102D50] overflow-hidden flex-shrink-0">{r.capaUrl ? <img src={r.capaUrl} alt="" className="w-full h-full object-cover" /> : <IconeComida chave={r.icone} nome={r.culinaria} size={36} strokeWidth={1.5} />}</div>
      <div className="flex-1 py-3 pr-3 min-w-0"><p className="font-extrabold text-[15px] text-[#102D50] tracking-tight truncate">{r.nome}</p><p className="text-xs text-gray-500 truncate">{r.culinaria}</p>
        <div className="flex items-center gap-2 mt-1 flex-wrap text-xs text-gray-500"><Estrelas nota={r.nota} /><span>•</span><span>{r.tempoMin} min</span><span>•</span><span className={r.taxaEntrega === 0 ? 'text-green-500' : ''}>{r.taxaEntrega === 0 ? 'Entrega grátis' : moeda(r.taxaEntrega)}</span></div></div>
    </button>
  );
}

export function Inicio(e: Estado) {
  const rest = useAsync(s => svc.listarRestaurantes({}, s), [], [] as RestauranteResumo[]);
  const cats = useAsync(s => svc.categoriasCulinaria(s), [], [] as { id: string; nome: string; icone: string }[]);
  const perfil = useAsync(s => svc.perfilCliente(s), [], null as Awaited<ReturnType<typeof svc.perfilCliente>> | null);
  return (
    <div className="flex flex-col bg-[#F4F9FF] min-h-screen pb-24 fade-in">
      <div className="px-5 pt-6 pb-6 rounded-b-[32px] bg-[#102D50] text-white relative overflow-hidden">
        <div aria-hidden className="absolute -right-16 -top-20 w-56 h-56 rounded-full bg-[#287BB8]/30 blur-2xl" />
        <div className="relative flex items-center justify-between gap-3">
          <button onClick={() => e.ir('endereco')} className="text-left min-w-0">
            <p className="text-[11px] text-white/60 uppercase tracking-[0.18em] font-semibold flex items-center gap-1"><MapPin size={12} strokeWidth={2} /> Entregar em</p>
            <p className="text-sm font-bold flex items-center gap-1 truncate">{e.endereco ? `${e.endereco.logradouro}, ${e.endereco.numero}` : 'Adicionar endereço'}<ChevronDown size={16} strokeWidth={2} /></p>
          </button>
          <button onClick={() => e.ir('perfil')} aria-label="Perfil" className="w-10 h-10 rounded-full bg-white/10 border border-white/20 flex items-center justify-center font-extrabold text-sm">{perfil.data?.nome?.[0]?.toUpperCase() ?? '?'}</button>
        </div>
        <h1 className="relative font-display text-[26px] leading-tight font-extrabold tracking-tight mt-5">{perfil.data ? `Olá, ${perfil.data.nome.split(' ')[0]}.` : 'Olá.'}<br /><span className="text-[#9CCCF2]">O que vai pedir hoje?</span></h1>
        <button onClick={() => e.ir('busca')} className="relative mt-4 w-full flex items-center bg-white rounded-2xl px-4 py-3.5 gap-3 text-left shadow-[0_12px_24px_-14px_rgba(0,0,0,0.5)]"><Search size={18} strokeWidth={2} className="text-[#174B7A]" /><span className="text-sm text-[#718096]">Buscar pratos e restaurantes</span></button>
      </div>
      {cats.data.length > 0 && <div className="px-5 pt-6"><TituloSecao>Categorias</TituloSecao><div className="flex gap-3 overflow-x-auto pb-1 scrollable">{cats.data.map(c => (
        <button key={c.id} onClick={() => e.ir('busca')} className="flex flex-col items-center gap-2 min-w-[72px] group"><span className="w-[68px] h-[68px] rounded-[22px] bg-white border border-[#E2EAF2] text-[#102D50] flex items-center justify-center shadow-[0_8px_20px_-14px_rgba(16,45,80,0.5)] transition group-hover:bg-[#102D50] group-hover:text-white"><IconeComida chave={c.icone} nome={c.nome} size={30} /></span><span className="text-xs font-semibold text-[#4A5A6E]">{c.nome}</span></button>))}</div></div>}
      <div className="px-5 pt-6"><div className="rounded-[28px] p-5 text-white relative overflow-hidden" style={{ background: 'linear-gradient(135deg,#0B1F38,#102D50 55%,#174B7A)' }}>
        <div aria-hidden className="absolute -right-6 -bottom-8 w-36 h-36 rounded-full border-[18px] border-white/5" />
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#9CCCF2]"><Sparkles size={13} strokeWidth={2} /> Entrega com código</span>
        <p className="font-display font-extrabold text-lg leading-snug mt-2 max-w-[230px]">Seu pedido só é entregue com o código de 5 dígitos.</p>
        <p className="text-xs text-white/60 mt-1.5 max-w-[240px]">Ele aparece aqui no app assim que o entregador retirar na loja.</p>
      </div></div>
      <div className="h-6" />
      <div className="px-5">{rest.semApi && <div className="mb-4"><AvisoSemApi /></div>}
        <TituloSecao>Restaurantes perto de você</TituloSecao>
        <Carga carregando={rest.carregando} erro={rest.erro} onTentar={rest.recarregar} vazio={rest.data.length === 0} iconeVazio={UtensilsCrossed} tituloVazio="Nenhum restaurante disponível" textoVazio="Ainda não há restaurantes atendendo o seu endereço.">
          <div className="flex flex-col gap-3">{rest.data.map(r => <CartaoRestaurante key={r.id} r={r} ir={e.ir} abrir={e.abrirLoja} />)}</div></Carga></div>
      <BarraInferior ativa="inicio" ir={e.ir} />
    </div>
  );
}

/* ── Busca ───────────────────────────────────────────────────── */
const filtros = [['', 'Todos'], ['proximos', 'Próximos'], ['populares', 'Populares'], ['avaliados', 'Melhor avaliados'], ['entrega_gratis', 'Entrega grátis']] as const;
export function Busca(e: Estado) {
  const [busca, setBusca] = useState(''); const [termo, setTermo] = useState(''); const [filtro, setFiltro] = useState('');
  useEffect(() => { const t = setTimeout(() => setTermo(busca.trim()), 350); return () => clearTimeout(t); }, [busca]);
  const req = useAsync(s => svc.listarRestaurantes({ busca: termo, filtro }, s), [termo, filtro], [] as RestauranteResumo[]);
  return (
    <div className="flex flex-col bg-white min-h-screen pb-20 fade-in">
      <div className="px-5 pt-6 pb-3"><Campo autoFocus placeholder="Buscar pratos e restaurantes" value={busca} onChange={setBusca} /></div>
      <div className="px-5 mb-4 flex gap-2 overflow-x-auto scrollable">{filtros.map(([k, r]) => <Chip key={k} ativo={filtro === k} onClick={() => setFiltro(k)}>{r}</Chip>)}</div>
      <div className="px-5"><Carga carregando={req.carregando} erro={req.erro} onTentar={req.recarregar} vazio={req.data.length === 0} iconeVazio={Search} tituloVazio="Nenhum restaurante encontrado" textoVazio="Tente outro nome ou filtro.">
        <div className="flex flex-col gap-3">{req.data.map(r => <CartaoRestaurante key={r.id} r={r} ir={e.ir} abrir={e.abrirLoja} />)}</div></Carga></div>
      <BarraInferior ativa="busca" ir={e.ir} />
    </div>
  );
}

/* ── Restaurante / cardápio ──────────────────────────────────── */
export function Restaurante(e: Estado) {
  const { lojaId, carrinho, setCarrinho, ir } = e;
  const loja = useAsync(s => (lojaId ? svc.obterRestaurante(lojaId, s) : Promise.resolve(null)), [lojaId], null as Awaited<ReturnType<typeof svc.obterRestaurante>> | null);
  const cardapio = useAsync(s => (lojaId ? svc.cardapioRestaurante(lojaId, s) : Promise.resolve({ categorias: [], produtos: [] as Produto[] })), [lojaId], { categorias: [] as { id: string; nome: string; icone: string; totalProdutos: number }[], produtos: [] as Produto[] });
  const [pendente, setPendente] = useState<Produto | null>(null);
  const noCarrinho = carrinho.filter(c => c.lojaId === lojaId);
  const qtd = (id: string) => noCarrinho.find(c => c.produtoId === id)?.quantidade ?? 0;
  const total = noCarrinho.reduce((s, c) => s + c.preco * c.quantidade, 0); const itens = noCarrinho.reduce((s, c) => s + c.quantidade, 0);
  const novoItem = (p: Produto) => ({ produtoId: p.id, lojaId: lojaId!, nome: p.nome, preco: p.preco, quantidade: 1, icone: p.icone, nota: p.nota });
  const adicionar = (p: Produto) => {
    if (carrinho.length > 0 && carrinho[0].lojaId !== lojaId) { setPendente(p); return; }
    const ex = carrinho.find(c => c.produtoId === p.id);
    setCarrinho(ex ? carrinho.map(c => (c.produtoId === p.id ? { ...c, quantidade: c.quantidade + 1 } : c)) : [...carrinho, novoItem(p)]);
  };
  const remover = (id: string) => setCarrinho(carrinho.map(c => (c.produtoId === id ? { ...c, quantidade: c.quantidade - 1 } : c)).filter(c => c.quantidade > 0));
  const l = loja.data;
  if (!lojaId) return <div className="min-h-screen bg-white"><CabecalhoTela titulo="Restaurante" aoVoltar={() => ir('inicio')} /><EstadoVazio titulo="Nenhum restaurante selecionado" /></div>;
  return (
    <div className="flex flex-col bg-white min-h-screen pb-32 fade-in">
      <div className="relative h-40 flex items-center justify-center text-7xl" style={{ background: 'linear-gradient(135deg,#102D50,#174B7A 60%,#287BB8)' }}>{l?.capaUrl ? <img src={l.capaUrl} alt="" className="absolute inset-0 w-full h-full object-cover" /> : <IconeComida chave={l?.icone} nome={l?.culinaria} size={64} strokeWidth={1.25} className="text-white/90" />}
        <button onClick={() => ir('inicio')} aria-label="Voltar" className="absolute top-4 left-4 bg-white/80 rounded-full w-9 h-9 flex items-center justify-center"><ArrowLeft className="ico" aria-hidden /></button></div>
      <div className="px-5 py-4"><Carga carregando={loja.carregando} erro={loja.erro} onTentar={loja.recarregar} vazio={!l} tituloVazio="Restaurante indisponível">{l && <>
        <h2 className="text-xl font-bold text-gray-800">{l.nome}</h2><p className="text-sm text-gray-500">{l.culinaria}</p>
        <div className="flex items-center gap-3 mt-2 flex-wrap text-xs text-gray-500"><Estrelas nota={l.nota} /><span>{l.totalAvaliacoes} avaliações</span><span><Clock3 className="ico" aria-hidden /> {l.tempoEntregaMin} min</span><span>{l.taxaEntrega === 0 ? 'Entrega grátis' : `Entrega ${moeda(l.taxaEntrega)}`}</span></div>
        {!l.aberta || !l.aceitandoPedidos ? <p className="mt-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-xs rounded-xl px-3 py-2">Este restaurante não está recebendo pedidos agora.</p> : null}</>}</Carga></div>
      <div className="px-5"><TituloSecao>Cardápio</TituloSecao>
        <Carga carregando={cardapio.carregando} erro={cardapio.erro} onTentar={cardapio.recarregar} vazio={cardapio.data.produtos.filter(p => p.disponivel).length === 0} iconeVazio={UtensilsCrossed} tituloVazio="Cardápio vazio" textoVazio="Este restaurante ainda não cadastrou produtos.">
          <div className="flex flex-col gap-3">{cardapio.data.produtos.filter(p => p.disponivel && p.estoque > 0).map(p => (
            <div key={p.id} className="flex gap-3 border border-gray-100 rounded-xl p-3"><div className="w-20 h-20 rounded-xl bg-gray-100 flex items-center justify-center text-4xl overflow-hidden flex-shrink-0">{p.imagemUrl ? <img src={p.imagemUrl} alt="" className="w-full h-full object-cover" /> : <IconeComida chave={p.icone} nome={p.nome} size={30} className="text-[#174B7A]" />}</div>
              <div className="flex-1 min-w-0"><p className="font-semibold text-sm text-gray-800">{p.nome}</p><p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{p.descricao}</p>
                <div className="flex items-center justify-between mt-2"><div><span className="font-bold text-red-500">{moeda(p.preco)}</span>{p.precoOriginal ? <span className="text-xs text-gray-400 line-through ml-1">{moeda(p.precoOriginal)}</span> : null}</div>
                  {qtd(p.id) > 0 ? <div className="flex items-center gap-2"><button aria-label="Remover um" onClick={() => remover(p.id)} className="w-7 h-7 rounded-full bg-gray-100 font-bold">−</button><span className="text-sm font-bold">{qtd(p.id)}</span><button aria-label="Adicionar um" onClick={() => adicionar(p)} className="w-7 h-7 rounded-full bg-red-500 text-white font-bold">+</button></div>
                    : <Botao pequeno onClick={() => adicionar(p)} disabled={!l?.aberta || !l?.aceitandoPedidos}>Adicionar +</Botao>}</div></div></div>))}</div></Carga></div>
      {itens > 0 && <div className="fixed bottom-16 left-1/2 -translate-x-1/2 w-[350px]"><button onClick={() => ir('carrinho')} className="w-full py-4 rounded-xl font-bold text-white flex items-center justify-between px-6 shadow-lg" style={{ background: '#287BB8' }}><span className="bg-white/30 px-2 py-0.5 rounded-lg text-sm">{itens}</span><span>Ver sacola</span><span>{moeda(total)}</span></button></div>}
      {pendente && <Confirmacao titulo="Trocar de restaurante?" mensagem="Sua sacola tem itens de outro restaurante. Deseja esvaziá-la e começar um novo pedido aqui?" rotuloConfirmar="Esvaziar e adicionar" onCancelar={() => setPendente(null)} onConfirmar={() => { setCarrinho([novoItem(pendente)]); setPendente(null); }} />}
      <BarraInferior ativa="inicio" ir={ir} />
    </div>
  );
}

/* ── Carrinho ────────────────────────────────────────────────── */
export function Carrinho(e: Estado) {
  const { carrinho, setCarrinho, ir, cupom, setCupom } = e; const lojaId = carrinho[0]?.lojaId ?? null;
  const loja = useAsync(s => (lojaId ? svc.obterRestaurante(lojaId, s) : Promise.resolve(null)), [lojaId], null as Awaited<ReturnType<typeof svc.obterRestaurante>> | null);
  const [codigo, setCodigo] = useState(''); const [erro, setErro] = useState<string | null>(null); const [aplicando, setAplicando] = useState(false);
  const subtotal = carrinho.reduce((s, c) => s + c.preco * c.quantidade, 0);
  const taxa = cupom?.freteGratis ? 0 : loja.data?.taxaEntrega ?? 0; const desconto = cupom?.desconto ?? 0;
  const total = Math.max(0, subtotal + taxa - desconto); const minimo = loja.data?.pedidoMinimo ?? 0; const abaixo = subtotal < minimo;
  const alterar = (id: string, d: number) => { setCarrinho(carrinho.map(c => (c.produtoId === id ? { ...c, quantidade: c.quantidade + d } : c)).filter(c => c.quantidade > 0)); setCupom(null); };
  const aplicar = async () => {
    const cod = codigo.trim().toUpperCase(); if (!cod) { setErro('Digite o código do cupom.'); return; }
    if (!lojaId) return; setAplicando(true); setErro(null);
    try { const r = await svc.validarCupom({ codigo: cod, lojaId, subtotal }); setCupom({ codigo: cod, desconto: r.desconto, freteGratis: r.freteGratis }); setCodigo(''); } catch (x) { setErro(mensagemDeErro(x)); } finally { setAplicando(false); }
  };
  return (
    <div className="flex flex-col bg-white min-h-screen fade-in"><CabecalhoTela titulo="Sua sacola" aoVoltar={() => ir(lojaId ? 'restaurante' : 'inicio')} />
      <div className="flex-1 px-5">{carrinho.length === 0 ? <EstadoVazio icone={ShoppingBag} titulo="Sua sacola está vazia" acao={<Botao variante="suave" onClick={() => ir('inicio')}>Ver restaurantes</Botao>} /> : <>
        {carrinho.map(i => <div key={i.produtoId} className="flex gap-3 items-center mb-4"><div className="w-14 h-14 rounded-[18px] bg-[#DCEEFF] text-[#102D50] flex items-center justify-center"><IconeComida chave={i.icone} nome={i.nome} size={26} /></div><div className="flex-1 min-w-0"><p className="font-semibold text-sm text-gray-800">{i.nome}</p><p className="text-sm text-gray-600">{moeda(i.preco)}</p></div>
          <div className="flex items-center gap-2"><button aria-label="Diminuir" onClick={() => alterar(i.produtoId, -1)} className="w-8 h-8 rounded-full bg-gray-100 font-bold">−</button><span className="font-bold w-5 text-center">{i.quantidade}</span><button aria-label="Aumentar" onClick={() => alterar(i.produtoId, 1)} className="w-8 h-8 rounded-full bg-red-500 text-white font-bold">+</button></div></div>)}
        <div className="flex gap-2 mt-2"><div className="flex-1"><Campo placeholder="Cupom de desconto" value={codigo} onChange={x => { setCodigo(x); setErro(null); }} mascara={x => x.toUpperCase().replace(/[^A-Z0-9_-]/g, '')} erro={erro ?? undefined} /></div><Botao carregando={aplicando} onClick={aplicar} className="h-[46px]">Aplicar</Botao></div>
        {cupom && <p className="text-xs text-green-600 mt-2">Cupom {cupom.codigo} aplicado. <button className="underline" onClick={() => setCupom(null)}>remover</button></p>}
        <div className="mt-5 space-y-1 text-sm border-t border-gray-100 pt-3"><div className="flex justify-between"><span className="text-gray-500">Subtotal</span><span>{moeda(subtotal)}</span></div><div className="flex justify-between"><span className="text-gray-500">Taxa de entrega</span><span>{loja.data ? moeda(taxa) : '—'}</span></div>
          {desconto > 0 && <div className="flex justify-between text-green-600"><span>Desconto</span><span>-{moeda(desconto)}</span></div>}<div className="flex justify-between font-bold text-base pt-2"><span>Total</span><span>{moeda(total)}</span></div></div>
        {abaixo && <p className="text-xs text-red-500 mt-3">Pedido mínimo deste restaurante: {moeda(minimo)}.</p>}</>}</div>
      {carrinho.length > 0 && <div className="px-5 pb-8 pt-4 flex flex-col gap-3"><Botao bloco variante="contorno" onClick={() => ir('restaurante')}>Adicionar mais itens</Botao><Botao bloco variante="destaque" disabled={abaixo || !loja.data} onClick={() => ir('pagamento')}>IR PARA O PAGAMENTO • {moeda(total)}</Botao></div>}
    </div>
  );
}

/* ── Pagamento ───────────────────────────────────────────────── */
const metodos: { id: MetodoPagamento; rotulo: string; icone: Icone }[] = [
  { id: 'pix', rotulo: 'PIX', icone: QrCode }, { id: 'cartao_app', rotulo: 'Cartão pelo app', icone: CreditCard }, { id: 'dinheiro_loja', rotulo: 'Dinheiro na entrega', icone: Banknote }, { id: 'cartao_loja', rotulo: 'Cartão na entrega', icone: HandCoins },
];
export function Pagamento(e: Estado) {
  const { carrinho, setCarrinho, ir, endereco, cupom, setCupom, metodo, setMetodo, cartaoId, setCartaoId, setPedidoId } = e; const lojaId = carrinho[0]?.lojaId ?? null;
  const cartoes = useAsync(s => svc.listarCartoes(s), [], [] as Awaited<ReturnType<typeof svc.listarCartoes>>);
  const loja = useAsync(s => (lojaId ? svc.obterRestaurante(lojaId, s) : Promise.resolve(null)), [lojaId], null as Awaited<ReturnType<typeof svc.obterRestaurante>> | null);
  const [obs, setObs] = useState(''); const [erro, setErro] = useState<string | null>(null); const [ocupado, setOcupado] = useState(false); const [pix, setPix] = useState<string | null>(null); const [copiado, setCopiado] = useState(false);
  const subtotal = carrinho.reduce((s, c) => s + c.preco * c.quantidade, 0); const taxa = cupom?.freteGratis ? 0 : loja.data?.taxaEntrega ?? 0;
  const total = useMemo(() => Math.max(0, subtotal + taxa - (cupom?.desconto ?? 0)), [subtotal, taxa, cupom]);
  const pagar = async () => {
    setErro(null);
    if (!endereco) { setErro('Informe o endereço de entrega.'); return; }
    if (metodo === 'cartao_app' && !cartaoId) { setErro('Escolha ou cadastre um cartão.'); return; }
    if (!lojaId) return; setOcupado(true);
    try {
      const r = await svc.criarPedido({ lojaId, itens: carrinho.map(c => ({ produtoId: c.produtoId, quantidade: c.quantidade })), enderecoId: endereco.id, metodoPagamento: metodo, cartaoId: metodo === 'cartao_app' ? cartaoId! : undefined, cupom: cupom?.codigo, observacoes: obs.trim() || undefined });
      setPedidoId(r.pedidoId); setCarrinho([]); setCupom(null);
      if (r.pix) setPix(r.pix.copiaECola); else ir('acompanhar');
    } catch (x) { setErro(mensagemDeErro(x)); } finally { setOcupado(false); }
  };
  if (pix) return (
    <div className="flex flex-col min-h-screen bg-white px-6 py-10 fade-in text-center gap-4 justify-center"><Tile icone={QrCode} tamanho={80} className="rounded-[28px] mb-4" /><h2 className="text-xl font-bold">Pague com PIX</h2><p className="text-sm text-gray-500">Copie o código e pague no app do seu banco. O pedido é confirmado automaticamente.</p>
      <textarea readOnly value={pix} rows={4} className="w-full border border-dashed border-gray-300 rounded-xl p-3 text-xs bg-gray-50 break-all" />
      <Botao bloco variante="contorno" onClick={() => { void navigator.clipboard?.writeText(pix); setCopiado(true); }}>{copiado ? 'CÓDIGO COPIADO' : 'COPIAR CÓDIGO'}</Botao><Botao bloco onClick={() => ir('acompanhar')}>ACOMPANHAR PEDIDO</Botao></div>
  );
  return (
    <div className="flex flex-col bg-white min-h-screen fade-in pb-8"><CabecalhoTela titulo="Pagamento" aoVoltar={() => ir('carrinho')} />
      <div className="px-5 space-y-4">
        <Cartao className="p-4 flex items-center justify-between gap-3"><div className="min-w-0"><p className="text-xs text-gray-400">Entregar em</p><p className="text-sm font-semibold text-gray-800 truncate">{endereco ? `${endereco.logradouro}, ${endereco.numero} — ${endereco.bairro}` : 'Nenhum endereço selecionado'}</p></div><Botao pequeno variante="suave" onClick={() => ir('endereco')}>{endereco ? 'Trocar' : 'Adicionar'}</Botao></Cartao>
        <h3 className="font-bold text-gray-800">Forma de pagamento</h3>
        <div className="flex flex-col gap-2">{metodos.map(m => <button key={m.id} onClick={() => setMetodo(m.id)} aria-pressed={metodo === m.id} className={`flex items-center gap-4 p-4 border rounded-xl text-left ${metodo === m.id ? 'border-red-500 bg-red-50' : 'border-gray-100'}`}><Tile icone={m.icone} tamanho={42} tom={metodo === m.id ? 'escuro' : 'claro'} /><span className="font-semibold text-gray-700">{m.rotulo}</span></button>)}</div>
        {metodo === 'cartao_app' && <div className="space-y-2"><Carga carregando={cartoes.carregando} erro={cartoes.erro} onTentar={cartoes.recarregar} vazio={cartoes.data.length === 0} iconeVazio={CreditCard} tituloVazio="Nenhum cartão salvo" textoVazio="Cadastre um cartão para pagar pelo app.">
          {cartoes.data.map(c => <button key={c.id} onClick={() => setCartaoId(c.id)} className={`w-full flex justify-between p-3 border rounded-xl text-sm ${cartaoId === c.id ? 'border-red-500 bg-red-50' : 'border-gray-100'}`}><span>{c.bandeira} •••• {c.final}</span><span className="text-gray-400">{c.validade}</span></button>)}</Carga>
          <Botao variante="suave" pequeno onClick={() => ir('cartao')}>+ Adicionar cartão</Botao></div>}
        <Campo rotulo="Observações para o restaurante" placeholder="Ex.: sem cebola" value={obs} onChange={setObs} maxLength={200} />
        <div className="flex justify-between font-bold border-t border-gray-100 pt-3"><span>Total</span><span>{moeda(total)}</span></div>
        <AlertaErro mensagem={erro} /><Botao bloco carregando={ocupado} onClick={pagar}>CONFIRMAR PEDIDO</Botao></div></div>
  );
}

/* ── Novo cartão ─────────────────────────────────────────────── */
export function NovoCartao({ ir, setCartaoId, setMetodo }: Estado) {
  const f = useFormulario({ titular: '', numero: '', validade: '', cvv: '' }, { titular: [v.min(3, 'Informe o nome impresso no cartão')], numero: [v.cartao()], validade: [v.validade()], cvv: [v.cvv()] });
  const salvar = async () => {
    const ok = await f.enviar(async d => {
      const token = await svc.tokenizarCartao({ numero: somenteDigitos(d.numero), validade: d.validade, cvv: d.cvv, titular: d.titular.trim().toUpperCase() });
      const novo = await svc.salvarCartao({ token, titular: d.titular.trim().toUpperCase() }); setCartaoId(novo.id); setMetodo('cartao_app');
    });
    if (ok) ir('pagamento');
  };
  const E = f.erros as Record<string, string | undefined>;
  return (
    <div className="flex flex-col bg-white min-h-screen fade-in pb-8"><CabecalhoTela titulo="Novo cartão" aoVoltar={() => ir('pagamento')} />
      <div className="px-5 space-y-4"><Campo rotulo="Nome impresso no cartão" autoComplete="cc-name" value={f.valores.titular} onChange={x => f.definir('titular', x)} erro={E.titular} />
        <Campo rotulo="Número do cartão" inputMode="numeric" autoComplete="cc-number" value={f.valores.numero} onChange={x => f.definir('numero', x)} mascara={mascaraCartao} erro={E.numero} placeholder="0000 0000 0000 0000" />
        <div className="grid grid-cols-2 gap-3"><Campo rotulo="Validade" inputMode="numeric" autoComplete="cc-exp" value={f.valores.validade} onChange={x => f.definir('validade', x)} mascara={mascaraValidade} erro={E.validade} placeholder="MM/AA" />
          <Campo rotulo="CVV" inputMode="numeric" autoComplete="cc-csc" value={f.valores.cvv} onChange={x => f.definir('cvv', x)} mascara={x => somenteDigitos(x).slice(0, 4)} erro={E.cvv} placeholder="123" /></div>
        <p className="text-xs text-gray-400">Seus dados são enviados com segurança ao processador de pagamento. O número completo não fica salvo.</p>
        <AlertaErro mensagem={f.erroGeral} /><Botao bloco carregando={f.enviando} onClick={salvar}>SALVAR CARTÃO</Botao></div></div>
  );
}
