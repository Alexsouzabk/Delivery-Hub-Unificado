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
const itens: { id: EntregadorScreen; rotulo: string; d: string }[] = [
  { id: 'home', rotulo: 'Início', d: 'M3 12L12 3l9 9v9a1 1 0 01-1 1h-5v-5H9v5H4a1 1 0 01-1-1v-9z' },
  { id: 'corridas', rotulo: 'Corridas', d: 'M12 2a10 10 0 100 20 10 10 0 000-20zM12 8v4l3 3' },
  { id: 'ganhos', rotulo: 'Ganhos', d: 'M12 1v22M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6' },
  { id: 'historico', rotulo: 'Histórico', d: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 012-2h2a2 2 0 012 2M9 5a2 2 0 002 2h2a2 2 0 002-2' },
  { id: 'perfil', rotulo: 'Perfil', d: 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 3a4 4 0 100 8 4 4 0 000-8z' },
];
export function BarraInferior({ ativa, ir, emEntrega }: { ativa: EntregadorScreen; ir: (t: EntregadorScreen) => void; emEntrega: boolean }) {
  return (
    <nav aria-label="Navegação" className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[390px] bg-white border-t border-gray-100 flex justify-around py-3 z-50 shadow-lg">
      {itens.map(i => (
        <button key={i.id} onClick={() => ir(i.id)} className="flex flex-col items-center gap-1 relative" aria-current={ativa === i.id ? 'page' : undefined}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={ativa === i.id ? '#174B7A' : '#9CA3AF'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={i.d} /></svg>
          {i.id === 'corridas' && emEntrega && <span className="absolute -top-0.5 right-0 w-2.5 h-2.5 rounded-full bg-red-500 border-2 border-white" />}
          <span className={cn('text-xs', ativa === i.id ? 'text-red-500 font-semibold' : 'text-gray-400')}>{i.rotulo}</span>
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
      <div className="flex items-center justify-between mb-3"><p className="font-semibold text-sm text-gray-800">{rotulo}</p>{enviado && <span className="text-xs text-green-600 font-semibold">✓ Enviado</span>}</div>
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
