import { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes, useState } from 'react';
import { API_NAO_CONFIGURADA } from '../lib/api';
import { cn } from '../utils/cn';

/* ══════════════════════════════════════════════════════════════════
   Kit visual único do HungryHub — mesmo padrão das telas do cliente:
   fonte Inter, vermelho #174B7A (principal), âmbar #287BB8 (destaque),
   campos cinza-50 com borda arredondada, cartões brancos rounded-2xl.
   ══════════════════════════════════════════════════════════════════ */

export const COR_PRINCIPAL = '#174B7A';
export const COR_DESTAQUE = '#287BB8';

/* ── Botões ───────────────────────────────────────────────────── */
type Variante = 'principal' | 'destaque' | 'contorno' | 'suave' | 'perigo' | 'fantasma';
const estilosBotao: Record<Variante, string> = {
  principal: 'bg-red-500 text-white hover:bg-red-600',
  destaque: 'text-white hover:brightness-95',
  contorno: 'border border-gray-300 text-gray-700 bg-white hover:bg-gray-50',
  suave: 'bg-red-50 text-red-600 hover:bg-red-100',
  perigo: 'border border-red-300 text-red-500 bg-white hover:bg-red-50',
  fantasma: 'text-gray-500 hover:bg-gray-100',
};

type BotaoProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: Variante; carregando?: boolean; bloco?: boolean; pequeno?: boolean;
};
export function Botao({ variante = 'principal', carregando, bloco, pequeno, className, children, disabled, style, ...r }: BotaoProps) {
  return (
    <button
      {...r}
      disabled={disabled || carregando}
      style={variante === 'destaque' ? { background: COR_DESTAQUE, ...style } : style}
      className={cn(
        'rounded-xl font-bold transition disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2',
        pequeno ? 'text-xs px-3 py-1.5 font-semibold rounded-lg' : 'text-sm py-3.5 px-5',
        bloco && 'w-full', estilosBotao[variante], className,
      )}
    >
      {carregando && <span className="w-4 h-4 rounded-full border-2 border-white/60 border-t-transparent animate-spin" />}
      {children}
    </button>
  );
}

/* ── Campos de formulário ─────────────────────────────────────── */
const baseCampo = 'w-full border rounded-xl px-4 py-3 text-sm outline-none transition bg-gray-50 focus:border-red-400';
const classeCampo = (erro?: string) => cn(baseCampo, erro ? 'border-red-400 bg-red-50' : 'border-gray-200');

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
      {rotulo && <label className="text-sm font-medium text-gray-700 mb-1 block">{rotulo}</label>}
      {prefixo ? (
        <div className={cn('flex border rounded-xl overflow-hidden bg-gray-50', erro ? 'border-red-400 bg-red-50' : 'border-gray-200')}>
          <span className="px-3 py-3 text-sm text-gray-500 border-r border-gray-200">{prefixo}</span>{input}
        </div>
      ) : input}
      {erro ? <p className="text-red-500 text-xs mt-1 ml-1" role="alert">{erro}</p>
        : ajuda ? <p className="text-gray-400 text-xs mt-1 ml-1">{ajuda}</p> : null}
    </div>
  );
}

export function CampoSenha({ rotulo, erro, onChange, ...r }: Omit<CampoProps, 'type' | 'mascara' | 'prefixo'>) {
  const [ver, setVer] = useState(false);
  return (
    <div>
      {rotulo && <label className="text-sm font-medium text-gray-700 mb-1 block">{rotulo}</label>}
      <div className="relative">
        <input {...r} type={ver ? 'text' : 'password'} aria-invalid={!!erro} onChange={e => onChange(e.target.value)} className={cn(classeCampo(erro), 'pr-12')} />
        <button type="button" onClick={() => setVer(!ver)} aria-label={ver ? 'Ocultar senha' : 'Mostrar senha'} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400">
          {ver ? '🙈' : '👁️'}
        </button>
      </div>
      {erro && <p className="text-red-500 text-xs mt-1 ml-1" role="alert">{erro}</p>}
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
      {rotulo && <label className="text-sm font-medium text-gray-700 mb-1 block">{rotulo}</label>}
      <select {...r} onChange={e => onChange(e.target.value)} className={cn(classeCampo(erro), className)}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {opcoes.map(o => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
      </select>
      {erro && <p className="text-red-500 text-xs mt-1 ml-1" role="alert">{erro}</p>}
    </div>
  );
}

type AreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange'> & { rotulo?: string; erro?: string; onChange: (v: string) => void };
export function AreaTexto({ rotulo, erro, onChange, className, ...r }: AreaProps) {
  return (
    <div>
      {rotulo && <label className="text-sm font-medium text-gray-700 mb-1 block">{rotulo}</label>}
      <textarea {...r} onChange={e => onChange(e.target.value)} className={cn(classeCampo(erro), 'resize-none', className)} />
      {erro && <p className="text-red-500 text-xs mt-1 ml-1" role="alert">{erro}</p>}
    </div>
  );
}

export function Interruptor({ ligado, onChange, rotulo }: { ligado: boolean; onChange: (v: boolean) => void; rotulo?: string }) {
  return (
    <button type="button" role="switch" aria-checked={ligado} aria-label={rotulo} onClick={() => onChange(!ligado)}
      className={cn('w-11 h-6 rounded-full transition relative flex-shrink-0', ligado ? 'bg-red-500' : 'bg-gray-300')}>
      <span className={cn('absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all', ligado ? 'left-[22px]' : 'left-0.5')} />
    </button>
  );
}

/* ── Estruturas ───────────────────────────────────────────────── */
export const Cartao = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cn('bg-white rounded-2xl border border-gray-100 shadow-sm', className)}>{children}</div>
);

export const Chip = ({ ativo, children, onClick }: { ativo?: boolean; children: ReactNode; onClick?: () => void }) => (
  <button type="button" onClick={onClick}
    className={cn('px-4 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition', ativo ? 'bg-gray-800 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200')}>
    {children}
  </button>
);

type Tom = 'verde' | 'vermelho' | 'amarelo' | 'azul' | 'laranja' | 'cinza' | 'roxo';
const tons: Record<Tom, string> = {
  verde: 'bg-green-50 text-green-600', vermelho: 'bg-red-50 text-red-600', amarelo: 'bg-yellow-50 text-yellow-700',
  azul: 'bg-blue-50 text-blue-600', laranja: 'bg-orange-50 text-orange-600', cinza: 'bg-gray-100 text-gray-600', roxo: 'bg-purple-50 text-purple-600',
};
export const Selo = ({ tom = 'cinza', children }: { tom?: Tom; children: ReactNode }) => (
  <span className={cn('text-xs px-2 py-1 rounded-full font-semibold whitespace-nowrap', tons[tom])}>{children}</span>
);

export function Indicador({ rotulo, valor, icone, detalhe }: { rotulo: string; valor: ReactNode; icone?: string; detalhe?: string }) {
  return (
    <Cartao className="p-4">
      {icone && <div className="text-2xl mb-2">{icone}</div>}
      <div className="text-2xl font-black text-gray-800 break-words">{valor}</div>
      <div className="text-xs text-gray-500 mt-0.5">{rotulo}</div>
      {detalhe && <div className="text-xs text-gray-400 mt-0.5">{detalhe}</div>}
    </Cartao>
  );
}

export function Modal({ titulo, onFechar, children, largura = 'md' }: { titulo: string; onFechar: () => void; children: ReactNode; largura?: 'sm' | 'md' | 'lg' }) {
  const w = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' }[largura];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={onFechar}>
      <div role="dialog" aria-modal="true" aria-label={titulo} className={cn('bg-white rounded-2xl shadow-2xl w-full max-h-[90vh] overflow-y-auto fade-in', w)} onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h3 className="font-bold text-gray-800 text-lg">{titulo}</h3>
          <button onClick={onFechar} aria-label="Fechar" className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200 text-gray-500 font-bold">✕</button>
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
export function EstadoVazio({ icone = '📭', titulo, texto, acao }: { icone?: string; titulo: string; texto?: string; acao?: ReactNode }) {
  return (
    <div className="text-center py-14 px-6 text-gray-400">
      <div className="text-5xl mb-3">{icone}</div>
      <p className="font-semibold text-gray-600">{titulo}</p>
      {texto && <p className="text-sm mt-1">{texto}</p>}
      {acao && <div className="mt-4 flex justify-center">{acao}</div>}
    </div>
  );
}

export const EstadoCarregando = ({ texto = 'Carregando…' }: { texto?: string }) => (
  <div className="flex flex-col items-center justify-center py-14 gap-3 text-gray-400" role="status">
    <span className="w-8 h-8 rounded-full border-4 border-gray-200 border-t-red-500 animate-spin" />
    <span className="text-sm">{texto}</span>
  </div>
);

export function EstadoErro({ mensagem, onTentar }: { mensagem: string; onTentar?: () => void }) {
  return (
    <div className="text-center py-12 px-6" role="alert">
      <div className="text-5xl mb-3">⚠️</div>
      <p className="font-semibold text-gray-700">Não foi possível carregar</p>
      <p className="text-sm text-gray-500 mt-1">{mensagem}</p>
      {onTentar && <div className="mt-4 flex justify-center"><Botao variante="suave" pequeno onClick={onTentar}>Tentar novamente</Botao></div>}
    </div>
  );
}

export const AvisoSemApi = () => (
  <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 text-xs rounded-xl px-4 py-3 leading-relaxed">
    ⚙️ {API_NAO_CONFIGURADA}
  </div>
);

export const AlertaErro = ({ mensagem }: { mensagem?: string | null }) =>
  mensagem ? <div role="alert" className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-xl px-4 py-3">{mensagem}</div> : null;

export const AlertaSucesso = ({ mensagem }: { mensagem?: string | null }) =>
  mensagem ? <div role="status" className="bg-green-50 border border-green-200 text-green-700 text-sm rounded-xl px-4 py-3">{mensagem}</div> : null;

/** Orquestra os 4 estados de uma listagem: carregando, erro, vazio, conteúdo. */
export function Carga({ carregando, erro, vazio, onTentar, tituloVazio, textoVazio, iconeVazio, acaoVazio, children }: {
  carregando: boolean; erro: string | null; vazio: boolean; onTentar?: () => void;
  tituloVazio: string; textoVazio?: string; iconeVazio?: string; acaoVazio?: ReactNode; children: ReactNode;
}) {
  if (carregando) return <EstadoCarregando />;
  if (erro) return <EstadoErro mensagem={erro} onTentar={onTentar} />;
  if (vazio) return <EstadoVazio icone={iconeVazio} titulo={tituloVazio} texto={textoVazio} acao={acaoVazio} />;
  return <>{children}</>;
}

/* ── Cabeçalhos ───────────────────────────────────────────────── */
export const SetaVoltar = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#174B7A" strokeWidth="2"><path d="M19 12H5M5 12l7-7M5 12l7 7" /></svg>
);

export function CabecalhoTela({ titulo, aoVoltar, direita }: { titulo: string; aoVoltar?: () => void; direita?: ReactNode }) {
  return (
    <div className="px-5 pt-6 pb-4 flex items-center gap-3">
      {aoVoltar && (
        <button onClick={aoVoltar} aria-label="Voltar" className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center"><SetaVoltar /></button>
      )}
      <h2 className="font-bold text-lg text-gray-800 flex-1">{titulo}</h2>
      {direita}
    </div>
  );
}

export function Avatar({ nome, foto, tamanho = 40 }: { nome: string; foto?: string | null; tamanho?: number }) {
  const ini = nome.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() ?? '').join('') || '?';
  return foto
    ? <img src={foto} alt={nome} style={{ width: tamanho, height: tamanho }} className="rounded-full object-cover" />
    : <div style={{ width: tamanho, height: tamanho, fontSize: tamanho * 0.38 }} className="rounded-full bg-red-50 text-red-500 font-bold flex items-center justify-center flex-shrink-0">{ini}</div>;
}

export const Estrelas = ({ nota }: { nota: number | null | undefined }) => (
  <span className="text-xs font-semibold text-gray-700">⭐ {nota != null ? nota.toFixed(1).replace('.', ',') : 'Novo'}</span>
);

export const TituloSecao = ({ children, acao }: { children: ReactNode; acao?: ReactNode }) => (
  <div className="flex justify-between items-center mb-3">
    <span className="font-bold text-gray-800">{children}</span>
    {acao}
  </div>
);
