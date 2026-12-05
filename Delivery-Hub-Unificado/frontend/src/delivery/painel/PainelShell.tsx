import { ReactNode, useState } from 'react';
import { cn } from '../utils/cn';
import { Avatar } from '../ui';

export type ItemMenu<T extends string> = { id: T; rotulo: string; icone: string };

/**
 * Casca única dos painéis (lojista e Admin Master): fundo cinza-50, menu lateral branco
 * com item ativo em vermelho, cartões brancos — o mesmo vocabulário visual do app do cliente.
 */
export default function PainelShell<T extends string>({ marca, subtitulo, icone, itens, ativo, aoNavegar, aoSair, titulo, topo, nomeUsuario, children }: {
  marca: string; subtitulo?: string; icone: ReactNode; itens: ItemMenu<T>[]; ativo: T; aoNavegar: (id: T) => void;
  aoSair: () => void; titulo: string; topo?: ReactNode; nomeUsuario?: string; children: ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden w-full">
      {aberto && <div className="fixed inset-0 bg-black/40 z-30 lg:hidden" onClick={() => setAberto(false)} />}

      <aside className={cn('fixed lg:static inset-y-0 left-0 z-40 w-64 flex flex-col bg-white border-r border-gray-100 transition-transform duration-300', aberto ? 'translate-x-0' : '-translate-x-full lg:translate-x-0')}>
        <div className="px-5 py-5 border-b border-gray-100 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center text-2xl flex-shrink-0" style={{ background: 'linear-gradient(135deg,#287BB8,#174B7A)' }}>{icone}</div>
          <div className="min-w-0">
            <p className="font-bold text-sm text-gray-800 truncate">{marca}</p>
            {subtitulo && <p className="text-xs text-gray-400 truncate">{subtitulo}</p>}
          </div>
        </div>
        <nav className="flex-1 px-3 py-4 overflow-y-auto" aria-label="Menu principal">
          <p className="text-xs text-gray-400 uppercase tracking-widest px-3 mb-2">Menu</p>
          {itens.map(i => (
            <button key={i.id} onClick={() => { aoNavegar(i.id); setAberto(false); }} aria-current={ativo === i.id ? 'page' : undefined}
              className={cn('w-full flex items-center gap-3 px-3 py-2.5 rounded-xl mb-1 text-sm font-medium transition',
                ativo === i.id ? 'bg-red-500 text-white shadow-md shadow-red-500/20' : 'text-gray-600 hover:bg-gray-100')}>
              <span className="text-lg w-6 text-center">{i.icone}</span>{i.rotulo}
            </button>
          ))}
        </nav>
        <div className="px-3 py-4 border-t border-gray-100">
          <button onClick={aoSair} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-red-500 hover:bg-red-50 transition">
            <span className="text-lg w-6 text-center">🚪</span> Sair
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="bg-white border-b border-gray-100 px-4 lg:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button onClick={() => setAberto(true)} aria-label="Abrir menu" className="lg:hidden w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#174B7A" strokeWidth="2"><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" /></svg>
            </button>
            <h1 className="font-bold text-gray-800 text-lg leading-none">{titulo}</h1>
          </div>
          <div className="flex items-center gap-3">
            {topo}
            {nomeUsuario && <Avatar nome={nomeUsuario} tamanho={36} />}
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-4 lg:p-6 fade-in">{children}</main>
      </div>
    </div>
  );
}
