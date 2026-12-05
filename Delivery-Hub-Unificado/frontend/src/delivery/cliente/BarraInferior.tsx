import { House, ReceiptText, Search, UserRound, type LucideIcon } from 'lucide-react';
import { Tela } from './estado';
import { cn } from '../utils/cn';

const itens: { id: Tela; rotulo: string; icone: LucideIcon }[] = [
  { id: 'inicio', rotulo: 'Início', icone: House },
  { id: 'busca', rotulo: 'Buscar', icone: Search },
  { id: 'pedidos', rotulo: 'Pedidos', icone: ReceiptText },
  { id: 'perfil', rotulo: 'Perfil', icone: UserRound },
];

export default function BarraInferior({ ativa, ir }: { ativa: Tela; ir: (t: Tela) => void }) {
  return (
    <nav aria-label="Navegação" className="fixed bottom-3 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-[366px] bg-[#102D50] rounded-[26px] flex justify-around px-2 py-2 z-50 shadow-[0_18px_40px_-16px_rgba(16,45,80,0.75)]">
      {itens.map(i => (
        <button key={i.id} onClick={() => ir(i.id)} className="flex flex-col items-center gap-0.5" aria-current={ativa === i.id ? 'page' : undefined}>
          <span className={cn('w-11 h-9 rounded-2xl flex items-center justify-center transition', ativa === i.id ? 'bg-white text-[#102D50]' : 'text-white/60')}><i.icone size={20} strokeWidth={1.9} aria-hidden /></span>
          <span className={cn('text-[10px] font-semibold', ativa === i.id ? 'text-white' : 'text-white/55')}>{i.rotulo}</span>
        </button>
      ))}
    </nav>
  );
}
