import { ReactNode, useState } from 'react';
import { LogOut, Menu } from 'lucide-react';
import { cn } from '../utils/cn';
import { Avatar, Icone, TRACO } from '../ui';

export type ItemMenu<T extends string> = { id: T; rotulo: string; icone: Icone };

/**
 * Casca única dos painéis (lojista e Admin Master): fundo cinza-50, menu lateral branco
 * com item ativo em vermelho, cartões brancos — o mesmo vocabulário visual do app do cliente.
 */
export default function PainelShell<T extends string>({ marca, subtitulo, icone: Marca, itens, ativo, aoNavegar, aoSair, titulo, topo, nomeUsuario, children }: {
  marca: string; subtitulo?: string; icone: Icone; itens: ItemMenu<T>[]; ativo: T; aoNavegar: (id: T) => void;
  aoSair: () => void; titulo: string; topo?: ReactNode; nomeUsuario?: string; children: ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  return (
    <div className="flex h-screen bg-[#F4F7FB] overflow-hidden w-full">
      {aberto && <div className="fixed inset-0 bg-black/40 z-30 lg:hidden" onClick={() => setAberto(false)} />}

      <aside className={cn('fixed lg:static inset-y-0 left-0 z-40 w-72 flex flex-col bg-[#102D50] text-white transition-transform duration-300', aberto ? 'translate-x-0' : '-translate-x-full lg:translate-x-0')}>
        <div className="px-6 py-6 flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0 bg-white text-[#102D50] shadow-lg"><Marca size={22} strokeWidth={TRACO} /></div>
          <div className="min-w-0">
            <p className="font-extrabold text-[15px] tracking-tight truncate">{marca}</p>
            {subtitulo && <p className="text-xs text-white/55 truncate">{subtitulo}</p>}
          </div>
        </div>
        <nav className="flex-1 px-3 py-4 overflow-y-auto" aria-label="Menu principal">
          <p className="text-[10px] font-bold text-white/40 uppercase tracking-[0.2em] px-3 mb-3">Menu</p>
          {itens.map(i => (
            <button key={i.id} onClick={() => { aoNavegar(i.id); setAberto(false); }} aria-current={ativo === i.id ? 'page' : undefined}
              className={cn('w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl mb-1 text-sm font-semibold transition',
                ativo === i.id ? 'bg-white text-[#102D50] shadow-[0_10px_24px_-14px_rgba(0,0,0,0.6)]' : 'text-white/70 hover:bg-white/10 hover:text-white')}>
              <i.icone size={18} strokeWidth={TRACO} aria-hidden />{i.rotulo}
            </button>
          ))}
        </nav>
        <div className="px-3 py-4 border-t border-white/10">
          <button onClick={aoSair} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-sm font-semibold text-white/70 hover:bg-white/10 hover:text-white transition">
            <LogOut size={18} strokeWidth={TRACO} aria-hidden /> Sair
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="bg-white/80 backdrop-blur border-b border-[#E2EAF2] px-4 lg:px-8 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button onClick={() => setAberto(true)} aria-label="Abrir menu" className="lg:hidden w-10 h-10 rounded-full bg-white border border-[#E2EAF2] flex items-center justify-center text-[#102D50]">
              <Menu size={18} strokeWidth={TRACO} />
            </button>
            <h1 className="font-extrabold text-[#102D50] text-xl tracking-tight leading-none">{titulo}</h1>
          </div>
          <div className="flex items-center gap-3">
            {topo}
            {nomeUsuario && <Avatar nome={nomeUsuario} tamanho={36} />}
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-4 lg:p-8 fade-in">{children}</main>
      </div>
    </div>
  );
}
