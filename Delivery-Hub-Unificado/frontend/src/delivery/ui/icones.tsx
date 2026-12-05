import {
  Beef, Beer, CakeSlice, Coffee, CookingPot, Croissant, CupSoda, Donut, Drumstick, EggFried, Fish, Flame, Hamburger,
  IceCreamBowl, LeafyGreen, type LucideIcon, type LucideProps, Pizza, Popcorn, Salad, Sandwich, Shrimp, Soup, Store,
  UtensilsCrossed, Wheat, Wine,
} from 'lucide-react';
import { cn } from '../utils/cn';

export type Icone = LucideIcon;

/** Traço único em todo o app: fino e arredondado, nunca preenchido. */
export const TRACO = 1.75;

const COMIDAS: [RegExp, LucideIcon][] = [
  [/pizz/, Pizza],
  [/hamburg|burger|smash/, Hamburger],
  [/sanduic|sandwich|lanche|wrap|beirute/, Sandwich],
  [/camar|frutos-do-mar|shrimp/, Shrimp],
  [/japon|sushi|temaki|peix|fish|poke/, Fish],
  [/churras|carne|grelh|steak|beef|espeto/, Beef],
  [/frango|chicken|asinha|galeto/, Drumstick],
  [/vegan|vegetar|natural|organ/, LeafyGreen],
  [/salad|saudav|fit|light/, Salad],
  [/sopa|caldo|ramen|lamen|pho/, Soup],
  [/massa|macarr|italian|caseir|marmit|brasil|prato|feijo|nordest|regional/, CookingPot],
  [/sorvet|acai|gelat/, IceCreamBowl],
  [/donut|rosquinh/, Donut],
  [/doce|sobremes|bolo|confeit|torta|brigad/, CakeSlice],
  [/padar|pao|paes|croiss|salgad/, Croissant],
  [/cafe-da-manha|breakfast|ovo/, EggFried],
  [/cafe|cafeter|coffee/, Coffee],
  [/cervej|chopp|bar$|boteco|petisc/, Beer],
  [/vinh|adega/, Wine],
  [/bebid|suco|refri|drink/, CupSoda],
  [/pipoc/, Popcorn],
  [/mexican|taco|burrit|apimentad|picant|spicy/, Flame],
  [/arab|esfih|esfir|kebab|padaria-arabe/, Wheat],
  [/^loja$/, Store],
];

const normalizar = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-');

/** Ícone da culinária/categoria a partir do slug ou do nome vindo da API. */
export function iconeComida(...chaves: (string | null | undefined)[]): LucideIcon {
  for (const chave of chaves) {
    if (!chave) continue;
    const n = normalizar(chave);
    const achado = COMIDAS.find(([re]) => re.test(n));
    if (achado) return achado[1];
  }
  return UtensilsCrossed;
}

export function IconeComida({ chave, nome, ...p }: { chave?: string | null; nome?: string | null } & LucideProps) {
  const I = iconeComida(chave, nome);
  return <I strokeWidth={TRACO} aria-hidden {...p} />;
}

type TomTile = 'claro' | 'branco' | 'escuro' | 'vidro';
const tonsTile: Record<TomTile, string> = {
  claro: 'bg-[#DCEEFF] text-[#102D50]',
  branco: 'bg-white text-[#102D50] border border-[#E2EAF2] shadow-[0_6px_18px_-10px_rgba(16,45,80,0.35)]',
  escuro: 'bg-[#102D50] text-white',
  vidro: 'bg-white/12 text-white border border-white/20 backdrop-blur',
};

/** Ladrilho arredondado com ícone — vocabulário visual de categorias, menus e indicadores. */
export function Tile({ icone: I, tom = 'claro', tamanho = 48, className }: { icone: LucideIcon; tom?: TomTile; tamanho?: number; className?: string }) {
  return (
    <span style={{ width: tamanho, height: tamanho }} className={cn('rounded-[18px] inline-flex items-center justify-center flex-shrink-0', tonsTile[tom], className)}>
      <I size={Math.round(tamanho * 0.46)} strokeWidth={TRACO} aria-hidden />
    </span>
  );
}
