import { Check, Gauge, History, Navigation, UserRound, Wallet, type LucideIcon } from 'lucide-react';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { EntregadorScreen } from '../types/entregador';
import { cn } from '../utils/cn';
import { AlertaErro, Botao, SetaVoltar } from '../ui';

/* ── Cabeçalho do cadastro (mesmo estilo das telas do cliente) ── */
export function CabecalhoCadastro({ aoVoltar, passo, total = 9, titulo = 'Cadastro' }: { aoVoltar: () => void; passo?: number; total?: number; titulo?: string }) {
  return (
    <div className="sticky top-0 z-10 bg-white">
      <div className="px-5 pt-6 pb-3 flex items-center gap-3">
        <button onClick={aoVoltar} aria-label="Voltar" className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center"><SetaVoltar /></button>
        <h2 className="font-bold text-lg text-gray-800 flex-1">{titulo}</h2>
        {passo && <span className="text-xs text-gray-400 font-semibold">{passo}/{total}</span>}
      </div>
      {passo && <div className="h-1 bg-gray-100 mx-5 rounded-full overflow-hidden mb-1"><div className="h-full bg-red-500 rounded-full transition-all" style={{ width: `${(passo / total) * 100}%` }} /></div>}
    </div>
  );
}

export const TelaCadastro = ({ aoVoltar, passo, titulo, subtitulo, rodape, children }: { aoVoltar: () => void; passo: number; titulo: string; subtitulo?: string; rodape: ReactNode; children: ReactNode }) => (
  <div className="flex flex-col min-h-screen bg-white fade-in">
    <CabecalhoCadastro aoVoltar={aoVoltar} passo={passo} />
    <div className="px-5 pt-4 pb-6 flex-1">
      <h2 className="text-xl font-bold text-gray-800">{titulo}</h2>
      {subtitulo && <p className="text-sm text-gray-500 mt-1">{subtitulo}</p>}
      <div className="mt-5 flex flex-col gap-4">{children}</div>
    </div>
    <div className="px-5 pb-8 flex flex-col gap-3">{rodape}</div>
  </div>
);

/* ── Barra inferior (igual à do cliente: ícone ativo em vermelho) ── */
const itens: { id: EntregadorScreen; rotulo: string; icone: LucideIcon }[] = [
  { id: 'home', rotulo: 'Início', icone: Gauge },
  { id: 'corridas', rotulo: 'Corridas', icone: Navigation },
  { id: 'ganhos', rotulo: 'Ganhos', icone: Wallet },
  { id: 'historico', rotulo: 'Histórico', icone: History },
  { id: 'perfil', rotulo: 'Perfil', icone: UserRound },
];
export function BarraInferior({ ativa, ir, emEntrega }: { ativa: EntregadorScreen; ir: (t: EntregadorScreen) => void; emEntrega: boolean }) {
  return (
    <nav aria-label="Navegação" className="fixed bottom-3 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-[366px] bg-[#102D50] rounded-[26px] flex justify-around px-2 py-2 z-50 shadow-[0_18px_40px_-16px_rgba(16,45,80,0.75)]">
      {itens.map(i => (
        <button key={i.id} onClick={() => ir(i.id)} className="flex flex-col items-center gap-0.5 relative" aria-current={ativa === i.id ? 'page' : undefined}>
          <span className={cn('w-11 h-9 rounded-2xl flex items-center justify-center transition', ativa === i.id ? 'bg-white text-[#102D50]' : 'text-white/60')}><i.icone size={20} strokeWidth={1.9} aria-hidden /></span>
          {i.id === 'corridas' && emEntrega && <span className="absolute -top-0.5 right-0 w-2.5 h-2.5 rounded-full bg-[#58A9E8] border-2 border-[#102D50]" />}
          <span className={cn('text-[10px] font-semibold', ativa === i.id ? 'text-white' : 'text-white/55')}>{i.rotulo}</span>
        </button>
      ))}
    </nav>
  );
}

/* ── Envio de foto/documento: usa a câmera/galeria reais do aparelho ── */
const TIPOS = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_MB = 8;

export function EnvioFoto({ rotulo, dica, camera, enviar, aoEnviado, concluido }: {
  rotulo: string; dica?: string; camera: 'environment' | 'user'; enviar: (arq: File) => Promise<void>; aoEnviado?: () => void; concluido?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(!!concluido);
  useEffect(() => () => { if (previa) URL.revokeObjectURL(previa); }, [previa]);

  const escolher = async (arq?: File) => {
    if (!arq) return;
    setErro(null);
    if (!TIPOS.includes(arq.type)) { setErro('Envie uma imagem JPG, PNG ou WebP.'); return; }
    if (arq.size > MAX_MB * 1024 * 1024) { setErro(`A imagem deve ter no máximo ${MAX_MB} MB.`); return; }
    if (arq.size < 20 * 1024) { setErro('A imagem parece pequena demais. Tire uma foto com mais qualidade.'); return; }
    setPrevia(URL.createObjectURL(arq)); setEnviando(true);
    try { await enviar(arq); setEnviado(true); aoEnviado?.(); }
    catch (e) { setEnviado(false); setErro(e instanceof Error ? e.message : 'Falha no envio.'); }
    finally { setEnviando(false); }
  };

  return (
    <div className="border border-gray-100 rounded-2xl p-4 bg-gray-50">
      <div className="flex items-center justify-between mb-3"><p className="font-semibold text-sm text-gray-800">{rotulo}</p>{enviado && <span className="text-xs text-green-600 font-semibold"><Check className="ico" aria-hidden /> Enviado</span>}</div>
      <div className="h-44 rounded-xl bg-white border border-dashed border-gray-300 flex items-center justify-center overflow-hidden">
        {previa ? <img src={previa} alt={rotulo} className="w-full h-full object-cover" /> : <span className="text-sm text-gray-400 px-6 text-center">{dica ?? 'Nenhuma imagem selecionada'}</span>}
      </div>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" capture={camera} className="hidden" onChange={e => { void escolher(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="mt-3 flex flex-col gap-2">
        <AlertaErro mensagem={erro} />
        <Botao bloco variante={enviado ? 'contorno' : 'principal'} carregando={enviando} onClick={() => ref.current?.click()}>{enviado ? 'TROCAR FOTO' : 'TIRAR / ESCOLHER FOTO'}</Botao>
      </div>
    </div>
  );
}
