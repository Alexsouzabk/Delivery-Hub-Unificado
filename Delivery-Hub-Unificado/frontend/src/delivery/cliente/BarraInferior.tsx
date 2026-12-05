import { Tela } from './estado';
import { cn } from '../utils/cn';

const itens: { id: Tela; rotulo: string; d: string }[] = [
  { id: 'inicio', rotulo: 'Início', d: 'M3 12L12 3l9 9v9a1 1 0 01-1 1h-5v-5H9v5H4a1 1 0 01-1-1v-9z' },
  { id: 'busca', rotulo: 'Buscar', d: 'M11 3a8 8 0 100 16 8 8 0 000-16zM21 21l-4.35-4.35' },
  { id: 'pedidos', rotulo: 'Pedidos', d: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 012-2h2a2 2 0 012 2M9 5a2 2 0 002 2h2a2 2 0 002-2' },
  { id: 'perfil', rotulo: 'Perfil', d: 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 3a4 4 0 100 8 4 4 0 000-8z' },
];

export default function BarraInferior({ ativa, ir }: { ativa: Tela; ir: (t: Tela) => void }) {
  return (
    <nav aria-label="Navegação" className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[390px] bg-white border-t border-gray-100 flex justify-around py-3 z-50 shadow-lg">
      {itens.map(i => (
        <button key={i.id} onClick={() => ir(i.id)} className="flex flex-col items-center gap-1" aria-current={ativa === i.id ? 'page' : undefined}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={ativa === i.id ? '#174B7A' : '#9CA3AF'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={i.d} /></svg>
          <span className={cn('text-xs', ativa === i.id ? 'text-red-500 font-semibold' : 'text-gray-400')}>{i.rotulo}</span>
        </button>
      ))}
    </nav>
  );
}
