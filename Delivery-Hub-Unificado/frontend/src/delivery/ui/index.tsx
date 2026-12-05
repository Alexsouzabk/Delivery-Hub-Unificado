import { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Inbox, PlugZap, Star, TriangleAlert, X } from 'lucide-react';
import { API_NAO_CONFIGURADA } from '../lib/api';
import { Icone, TRACO, Tile } from './icones';

export * from './icones';
import { cn } from '../utils/cn';

/* ══════════════════════════════════════════════════════════════════
   Kit visual único da Brisa: azul-marinho #102D50 como âncora,
   azul institucional #174B7A nas ações, títulos em Plus Jakarta Sans,
   cartões brancos rounded-3xl, chips em pílula e ícones Lucide de traço fino.
   ══════════════════════════════════════════════════════════════════ */

export const COR_PRINCIPAL = '#174B7A';
export const COR_DESTAQUE = '#287BB8';

/* ── Botões ───────────────────────────────────────────────────── */
type Variante = 'principal' | 'destaque' | 'contorno' | 'suave' | 'perigo' | 'fantasma';
const estilosBotao: Record<Variante, string> = {
  principal: 'bg-[#102D50] text-white hover:bg-[#174B7A] shadow-[0_10px_24px_-12px_rgba(16,45,80,0.65)]',
  destaque: 'text-white hover:brightness-110 shadow-[0_10px_24px_-12px_rgba(23,75,122,0.7)]',
  contorno: 'border border-[#E2EAF2] text-[#102D50] bg-white hover:border-[#BFDDF7] hover:bg-[#F4F9FF]',
  suave: 'bg-[#DCEEFF] text-[#102D50] hover:bg-[#BFDDF7]',
  perigo: 'border border-[#F3C4C4] text-[#C24141] bg-white hover:bg-[#FDEAEA]',
  fantasma: 'text-[#4A5A6E] hover:bg-[#EDF2F8]',
};

type BotaoProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: Variante; carregando?: boolean; bloco?: boolean; pequeno?: boolean;
};
export function Botao({ variante = 'principal', carregando, bloco, pequeno, className, children, disabled, style, ...r }: BotaoProps) {
  return (
    <button
      {...r}
      disabled={disabled || carregando}
      style={variante === 'destaque' ? { background: 'linear-gradient(135deg,#174B7A,#287BB8)', ...style } : style}
      className={cn(
        'rounded-2xl font-bold tracking-tight transition active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none inline-flex items-center justify-center gap-2 [&_svg]:shrink-0',
        pequeno ? 'text-xs px-3.5 py-2 font-semibold rounded-xl' : 'text-sm py-3.5 px-5',
        bloco && 'w-full', estilosBotao[variante], className,
      )}
    >
      {carregando && <span className="w-4 h-4 rounded-full border-2 border-white/60 border-t-transparent animate-spin" />}
      {children}
    </button>
  );
}

/* ── Campos de formulário ─────────────────────────────────────── */
const baseCampo = 'w-full border rounded-2xl px-4 py-3 text-sm text-[#1C2938] placeholder:text-[#A0AEC0] outline-none transition bg-white focus:border-[#58A9E8] focus:ring-4 focus:ring-[#DCEEFF]';
const classeCampo = (erro?: string) => cn(baseCampo, erro ? 'border-[#D95757] bg-[#FDEAEA]/40' : 'border-[#E2EAF2]');

type CampoProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> & {
  rotulo?: string; erro?: string; ajuda?: string; onChange: (valor: string) => void;
  mascara?: (v: string) => string; prefixo?: ReactNode;
};
export function Campo({ rotulo, erro, ajuda, onChange, mascara, prefixo, className, ...r }: CampoProps) {
  const input = (
    <input
      {...r}
      aria-invalid={!!erro}
      onChange={e => onChange(mascara ? mascara(e.target.value) : e.target.value)}
      className={cn(prefixo ? 'flex-1 px-4 py-3 text-sm bg-transparent outline-none' : classeCampo(erro), className)}
    />
  );
  return (
    <div>
      {rotulo && <label className="text-[13px] font-semibold text-[#1C2938] mb-1.5 block">{rotulo}</label>}
      {prefixo ? (
        <div className={cn('flex border rounded-2xl overflow-hidden bg-white transition focus-within:border-[#58A9E8] focus-within:ring-4 focus-within:ring-[#DCEEFF]', erro ? 'border-[#D95757]' : 'border-[#E2EAF2]')}>
          <span className="px-3 py-3 text-sm text-[#718096] border-r border-[#E2EAF2] flex items-center">{prefixo}</span>{input}
        </div>
      ) : input}
      {erro ? <p className="text-[#C24141] text-xs mt-1.5 ml-1" role="alert">{erro}</p>
        : ajuda ? <p className="text-gray-400 text-xs mt-1 ml-1">{ajuda}</p> : null}
    </div>
  );
}

export function CampoSenha({ rotulo, erro, onChange, ...r }: Omit<CampoProps, 'type' | 'mascara' | 'prefixo'>) {
  const [ver, setVer] = useState(false);
  return (
    <div>
      {rotulo && <label className="text-[13px] font-semibold text-[#1C2938] mb-1.5 block">{rotulo}</label>}
      <div className="relative">
        <input {...r} type={ver ? 'text' : 'password'} aria-invalid={!!erro} onChange={e => onChange(e.target.value)} className={cn(classeCampo(erro), 'pr-12')} />
        <button type="button" onClick={() => setVer(!ver)} aria-label={ver ? 'Ocultar senha' : 'Mostrar senha'} className="absolute right-4 top-1/2 -translate-y-1/2 text-[#718096] hover:text-[#102D50]">
          {ver ? <EyeOff size={18} strokeWidth={TRACO} /> : <Eye size={18} strokeWidth={TRACO} />}
        </button>
      </div>
      {erro && <p className="text-[#C24141] text-xs mt-1.5 ml-1" role="alert">{erro}</p>}
    </div>
  );
}

type SeletorProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> & {
  rotulo?: string; erro?: string; onChange: (valor: string) => void;
  opcoes: { valor: string; rotulo: string }[]; placeholder?: string;
};
export function Seletor({ rotulo, erro, onChange, opcoes, placeholder, className, ...r }: SeletorProps) {
  return (
    <div>
      {rotulo && <label className="text-[13px] font-semibold text-[#1C2938] mb-1.5 block">{rotulo}</label>}
      <select {...r} onChange={e => onChange(e.target.value)} className={cn(classeCampo(erro), className)}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {opcoes.map(o => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
      </select>
      {erro && <p className="text-[#C24141] text-xs mt-1.5 ml-1" role="alert">{erro}</p>}
    </div>
  );
}

type AreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange'> & { rotulo?: string; erro?: string; onChange: (v: string) => void };
export function AreaTexto({ rotulo, erro, onChange, className, ...r }: AreaProps) {
  return (
    <div>
      {rotulo && <label className="text-[13px] font-semibold text-[#1C2938] mb-1.5 block">{rotulo}</label>}
      <textarea {...r} onChange={e => onChange(e.target.value)} className={cn(classeCampo(erro), 'resize-none', className)} />
      {erro && <p className="text-[#C24141] text-xs mt-1.5 ml-1" role="alert">{erro}</p>}
    </div>
  );
}

export function Interruptor({ ligado, onChange, rotulo }: { ligado: boolean; onChange: (v: boolean) => void; rotulo?: string }) {
  return (
    <button type="button" role="switch" aria-checked={ligado} aria-label={rotulo} onClick={() => onChange(!ligado)}
      className={cn('w-11 h-6 rounded-full transition relative flex-shrink-0', ligado ? 'bg-[#174B7A]' : 'bg-[#CBD6E2]')}>
      <span className={cn('absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all', ligado ? 'left-[22px]' : 'left-0.5')} />
    </button>
  );
}

/* ── Estruturas ───────────────────────────────────────────────── */
export const Cartao = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cn('bg-white rounded-3xl border border-[#E2EAF2] shadow-[0_12px_32px_-22px_rgba(16,45,80,0.45)]', className)}>{children}</div>
);

export const Chip = ({ ativo, children, onClick }: { ativo?: boolean; children: ReactNode; onClick?: () => void }) => (
  <button type="button" onClick={onClick}
    className={cn('px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition border inline-flex items-center gap-1.5', ativo ? 'bg-[#102D50] border-[#102D50] text-white shadow-[0_8px_18px_-10px_rgba(16,45,80,0.7)]' : 'bg-white border-[#E2EAF2] text-[#4A5A6E] hover:border-[#BFDDF7] hover:text-[#102D50]')}>
    {children}
  </button>
);

type Tom = 'verde' | 'vermelho' | 'amarelo' | 'azul' | 'laranja' | 'cinza' | 'roxo';
const tons: Record<Tom, string> = {
  verde: 'bg-[#E3F5EC] text-[#1E7A4F]', vermelho: 'bg-[#FDEAEA] text-[#C24141]', amarelo: 'bg-[#FEF4E2] text-[#9A5B12]',
  azul: 'bg-[#DCEEFF] text-[#174B7A]', laranja: 'bg-[#EAF4FF] text-[#287BB8]', cinza: 'bg-[#EDF2F8] text-[#4A5A6E]', roxo: 'bg-[#102D50] text-white',
};
export const Selo = ({ tom = 'cinza', children }: { tom?: Tom; children: ReactNode }) => (
  <span className={cn('text-[11px] px-2.5 py-1 rounded-full font-bold whitespace-nowrap inline-flex items-center gap-1 [&_svg]:size-3', tons[tom])}>{children}</span>
);

export function Indicador({ rotulo, valor, icone, detalhe }: { rotulo: string; valor: ReactNode; icone?: Icone; detalhe?: string }) {
  return (
    <Cartao className="p-4">
      {icone && <Tile icone={icone} tamanho={38} className="mb-3" />}
      <div className="text-xl font-black text-[#102D50] break-words tracking-tight">{valor}</div>
      <div className="text-xs font-medium text-[#718096] mt-0.5">{rotulo}</div>
      {detalhe && <div className="text-xs text-[#A0AEC0] mt-0.5">{detalhe}</div>}
    </Cartao>
  );
}

export function Modal({ titulo, onFechar, children, largura = 'md' }: { titulo: string; onFechar: () => void; children: ReactNode; largura?: 'sm' | 'md' | 'lg' }) {
  const w = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' }[largura];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B1F38]/55 backdrop-blur-sm" onClick={onFechar}>
      <div role="dialog" aria-modal="true" aria-label={titulo} className={cn('bg-white rounded-3xl shadow-2xl w-full max-h-[90vh] overflow-y-auto fade-in', w)} onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h3 className="font-bold text-gray-800 text-lg">{titulo}</h3>
          <button onClick={onFechar} aria-label="Fechar" className="w-9 h-9 rounded-full bg-[#EDF2F8] flex items-center justify-center hover:bg-[#E2EAF2] text-[#102D50]"><X size={18} strokeWidth={TRACO} /></button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

export function Confirmacao({ titulo, mensagem, rotuloConfirmar = 'Confirmar', carregando, onConfirmar, onCancelar }: {
  titulo: string; mensagem: string; rotuloConfirmar?: string; carregando?: boolean; onConfirmar: () => void; onCancelar: () => void;
}) {
  return (
    <Modal titulo={titulo} onFechar={onCancelar} largura="sm">
      <p className="text-sm text-gray-600 mb-5">{mensagem}</p>
      <div className="flex gap-3">
        <Botao variante="contorno" bloco onClick={onCancelar}>Cancelar</Botao>
        <Botao variante="principal" bloco carregando={carregando} onClick={onConfirmar}>{rotuloConfirmar}</Botao>
      </div>
    </Modal>
  );
}

/* ── Estados de tela (sem dados fictícios) ────────────────────── */
export function EstadoVazio({ icone = Inbox, titulo, texto, acao }: { icone?: Icone; titulo: string; texto?: string; acao?: ReactNode }) {
  return (
    <div className="text-center py-14 px-6 text-[#718096]">
      <Tile icone={icone} tamanho={72} className="mb-4 rounded-[26px]" />
      <p className="font-bold text-[#102D50]">{titulo}</p>
      {texto && <p className="text-sm mt-1">{texto}</p>}
      {acao && <div className="mt-4 flex justify-center">{acao}</div>}
    </div>
  );
}

export const EstadoCarregando = ({ texto = 'Carregando…' }: { texto?: string }) => (
  <div className="flex flex-col items-center justify-center py-14 gap-3 text-gray-400" role="status">
    <span className="w-9 h-9 rounded-full border-[3px] border-[#DCEEFF] border-t-[#174B7A] animate-spin" />
    <span className="text-sm">{texto}</span>
  </div>
);

export function EstadoErro({ mensagem, onTentar }: { mensagem: string; onTentar?: () => void }) {
  return (
    <div className="text-center py-12 px-6" role="alert">
      <span className="w-[72px] h-[72px] mb-4 rounded-[26px] bg-[#FDEAEA] text-[#C24141] inline-flex items-center justify-center"><TriangleAlert size={32} strokeWidth={TRACO} /></span>
      <p className="font-bold text-[#102D50]">Não foi possível carregar</p>
      <p className="text-sm text-gray-500 mt-1">{mensagem}</p>
      {onTentar && <div className="mt-4 flex justify-center"><Botao variante="suave" pequeno onClick={onTentar}>Tentar novamente</Botao></div>}
    </div>
  );
}

export const AvisoSemApi = () => (
  <div className="bg-[#FEF4E2] border border-[#F6DDB1] text-[#7A4A10] text-xs rounded-2xl px-4 py-3 leading-relaxed flex gap-2.5 items-start">
    <PlugZap size={16} strokeWidth={TRACO} className="mt-0.5 shrink-0" /><span>{API_NAO_CONFIGURADA}</span>
  </div>
);

export const AlertaErro = ({ mensagem }: { mensagem?: string | null }) =>
  mensagem ? <div role="alert" className="bg-[#FDEAEA] border border-[#F3C4C4] text-[#C24141] text-sm rounded-2xl px-4 py-3">{mensagem}</div> : null;

export const AlertaSucesso = ({ mensagem }: { mensagem?: string | null }) =>
  mensagem ? <div role="status" className="bg-[#E3F5EC] border border-[#BFE6D1] text-[#1E7A4F] text-sm rounded-2xl px-4 py-3">{mensagem}</div> : null;

/** Orquestra os 4 estados de uma listagem: carregando, erro, vazio, conteúdo. */
export function Carga({ carregando, erro, vazio, onTentar, tituloVazio, textoVazio, iconeVazio, acaoVazio, children }: {
  carregando: boolean; erro: string | null; vazio: boolean; onTentar?: () => void;
  tituloVazio: string; textoVazio?: string; iconeVazio?: Icone; acaoVazio?: ReactNode; children: ReactNode;
}) {
  if (carregando) return <EstadoCarregando />;
  if (erro) return <EstadoErro mensagem={erro} onTentar={onTentar} />;
  if (vazio) return <EstadoVazio icone={iconeVazio} titulo={tituloVazio} texto={textoVazio} acao={acaoVazio} />;
  return <>{children}</>;
}

/* ── Cabeçalhos ───────────────────────────────────────────────── */
export const SetaVoltar = () => (
  <ArrowLeft size={18} strokeWidth={2} className="text-[#102D50]" />
);

export function CabecalhoTela({ titulo, aoVoltar, direita }: { titulo: string; aoVoltar?: () => void; direita?: ReactNode }) {
  return (
    <div className="px-5 pt-6 pb-4 flex items-center gap-3 sticky top-0 z-20 bg-white/85 backdrop-blur">
      {aoVoltar && (
        <button onClick={aoVoltar} aria-label="Voltar" className="w-10 h-10 rounded-full bg-white border border-[#E2EAF2] shadow-sm flex items-center justify-center hover:bg-[#F4F9FF]"><SetaVoltar /></button>
      )}
      <h2 className="font-extrabold text-lg text-[#102D50] tracking-tight flex-1">{titulo}</h2>
      {direita}
    </div>
  );
}

export function Avatar({ nome, foto, tamanho = 40 }: { nome: string; foto?: string | null; tamanho?: number }) {
  const ini = nome.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() ?? '').join('') || '?';
  return foto
    ? <img src={foto} alt={nome} style={{ width: tamanho, height: tamanho }} className="rounded-full object-cover" />
    : <div style={{ width: tamanho, height: tamanho, fontSize: tamanho * 0.38 }} className="rounded-full bg-[#DCEEFF] text-[#102D50] font-extrabold flex items-center justify-center flex-shrink-0 ring-2 ring-white">{ini}</div>;
}

export const Estrelas = ({ nota }: { nota: number | null | undefined }) => (
  <span className="text-xs font-bold text-[#102D50] inline-flex items-center gap-1"><Star size={13} strokeWidth={TRACO} className="fill-[#58A9E8] text-[#58A9E8]" />{nota != null ? nota.toFixed(1).replace('.', ',') : 'Novo'}</span>
);

export const TituloSecao = ({ children, acao }: { children: ReactNode; acao?: ReactNode }) => (
  <div className="flex justify-between items-center mb-3">
    <span className="font-extrabold text-[#102D50] tracking-tight">{children}</span>
    {acao}
  </div>
);
