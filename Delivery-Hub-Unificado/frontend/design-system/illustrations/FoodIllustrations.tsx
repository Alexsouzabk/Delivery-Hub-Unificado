/**
 * ═══════════════════════════════════════════════════════════════
 *  DESIGN SYSTEM — FOOD ILLUSTRATIONS (React / TSX)
 *  Brisa Delivery · Componentes SVG prontos para React
 * ───────────────────────────────────────────────────────────────
 *  Uso:
 *    import { BurgerIllustration } from "./FoodIllustrations";
 *    <BurgerIllustration className="w-12 h-12" />
 *
 *  Todas as cores referenciam os tokens CSS do design system.
 *  Para funcionar, o arquivo tokens/colors.css deve estar
 *  importado no escopo CSS da aplicação.
 *
 *  Compatível com:
 *    ✅ React 17+ (JSX transform automático)
 *    ✅ Next.js 13+ (App Router e Pages)
 *    ✅ Vite + React
 *    ✅ Remix / Astro (com integração React)
 * ═══════════════════════════════════════════════════════════════
 */

import type { SVGProps } from "react";

export type IllustrationProps = SVGProps<SVGSVGElement>;

/** Propriedades compartilhadas entre todos os SVGs */
const sharedProps = {
  viewBox: "0 0 64 64",
  fill: "none",
  xmlns: "http://www.w3.org/2000/svg",
} as const;

/**
 * Paleta mapeada aos tokens CSS.
 * Para mudar a identidade visual do sistema inteiro,
 * altere apenas os tokens em colors.css — sem tocar nos SVGs.
 */
const p = {
  outline:  "var(--color-primary)",          // #102D50 — cor âncora
  ink:      "var(--text-primary)",            // #1C2938 — contornos
  navy:     "var(--bg-dark-warm)",            // #102D50 — preenchimentos escuros
  medium:   "var(--color-sage)",              // #287BB8 — elementos secundários
  accent:   "var(--color-mustard)",           // #58A9E8 — destaques
  light:    "var(--color-terracotta-light)",  // #DCEEFF — preenchimentos suaves
  soft:     "var(--bg-surface-warm)",         // #DCEEFF — fundos alternativos
  white:    "var(--bg-surface)",              // #FFFFFF — brilhos e realces
} as const;


/** Hambúrguer artesanal */
export function BurgerIllustration(props: IllustrationProps) {
  return (
    <svg {...sharedProps} {...props}>
      {/* Pão superior com sementes */}
      <path
        d="M16 28C16 20.82 23.16 16 32 16C40.84 16 48 20.82 48 28V30H16V28Z"
        fill={p.accent} stroke={p.ink} strokeWidth="2.2"
        strokeLinecap="round" strokeLinejoin="round"
      />
      {/* Alface */}
      <path
        d="M20 32H44C44 35.87 41.31 39 38 39H26C22.69 39 20 35.87 20 32Z"
        fill={p.medium} stroke={p.ink} strokeWidth="2.2"
        strokeLinecap="round" strokeLinejoin="round"
      />
      {/* Carne */}
      <rect x="18" y="39" width="28" height="6" rx="3"
        fill={p.navy} stroke={p.ink} strokeWidth="2.2"
      />
      {/* Pão inferior */}
      <path
        d="M18 45H46C46 49.42 42.42 53 38 53H26C21.58 53 18 49.42 18 45Z"
        fill={p.outline} stroke={p.ink} strokeWidth="2.2"
        strokeLinecap="round" strokeLinejoin="round"
      />
      {/* Sementes do pão */}
      <circle cx="25" cy="24" r="1.5" fill={p.white} />
      <circle cx="32" cy="22" r="1.5" fill={p.white} />
      <circle cx="39" cy="24" r="1.5" fill={p.white} />
    </svg>
  );
}

/** Fatia de pizza napolitana */
export function PizzaIllustration(props: IllustrationProps) {
  return (
    <svg {...sharedProps} {...props}>
      {/* Massa */}
      <path
        d="M20 14C30 14 39.4 18.43 46 26L33 50C29.17 44.74 21.87 33.94 20 14Z"
        fill={p.light} stroke={p.ink} strokeWidth="2.2"
        strokeLinecap="round" strokeLinejoin="round"
      />
      {/* Crosta */}
      <path d="M20 14C26.18 15.73 34.72 20.62 46 26"
        stroke={p.outline} strokeWidth="3" strokeLinecap="round"
      />
      {/* Toppings */}
      <circle cx="30" cy="26" r="3.3" fill={p.outline} />
      <circle cx="27" cy="34" r="2.6" fill={p.medium} />
      <circle cx="36" cy="32" r="2.8" fill={p.outline} />
      <circle cx="31" cy="42" r="2.7" fill={p.accent} />
      {/* Brilho */}
      <path d="M25 20C32.4 21.96 38.09 24.09 42 27"
        stroke={p.white} strokeWidth="1.8" strokeLinecap="round"
      />
    </svg>
  );
}

/** Tigela de ramen / noodles */
export function NoodlesIllustration(props: IllustrationProps) {
  return (
    <svg {...sharedProps} {...props}>
      {/* Hashi (palitinhos) */}
      <path d="M18 18L42 12" stroke={p.ink} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M22 22L46 16" stroke={p.ink} strokeWidth="2.4" strokeLinecap="round" />
      {/* Tigela */}
      <path
        d="M14 30H50C49.03 42.89 41.7 50 32 50C22.3 50 14.97 42.89 14 30Z"
        fill={p.light} stroke={p.ink} strokeWidth="2.2"
        strokeLinecap="round" strokeLinejoin="round"
      />
      {/* Borda da tigela */}
      <path d="M17 30H47" stroke={p.outline} strokeWidth="2.2" strokeLinecap="round" />
      {/* Noodles em ondas */}
      <path d="M21 24C21 24 20 28 24 31" stroke={p.accent} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M28 23C28 23 27 28 31 31" stroke={p.accent} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M35 23C35 23 34 28 38 31" stroke={p.accent} strokeWidth="2.6" strokeLinecap="round" />
      {/* Toppings */}
      <circle cx="24" cy="37" r="3"   fill={p.medium} />
      <circle cx="34" cy="40" r="3.3" fill={p.outline} />
    </svg>
  );
}

/** Bowl vegano com folhas */
export function VeggieIllustration(props: IllustrationProps) {
  return (
    <svg {...sharedProps} {...props}>
      {/* Prato */}
      <path
        d="M14 34H50C49.03 44.28 41.7 50 32 50C22.3 50 14.97 44.28 14 34Z"
        fill={p.soft} stroke={p.ink} strokeWidth="2.2"
        strokeLinecap="round" strokeLinejoin="round"
      />
      <path d="M17 34H47" stroke={p.medium} strokeWidth="2.2" strokeLinecap="round" />
      {/* Folha esquerda */}
      <path
        d="M24 19C27.31 19 30 21.69 30 25C30 29.79 26.88 34.69 24 37C21.12 34.69 18 29.79 18 25C18 21.69 20.69 19 24 19Z"
        fill={p.medium} stroke={p.ink} strokeWidth="2.2"
        strokeLinecap="round" strokeLinejoin="round"
      />
      {/* Folha direita */}
      <path
        d="M40 16C43.31 16 46 18.69 46 22C46 26.79 42.88 31.69 40 34C37.12 31.69 34 26.79 34 22C34 18.69 36.69 16 40 16Z"
        fill={p.accent} stroke={p.ink} strokeWidth="2.2"
        strokeLinecap="round" strokeLinejoin="round"
      />
      {/* Nervuras */}
      <path d="M24 24C24 28 24 31 24 34" stroke={p.white} strokeWidth="2" strokeLinecap="round" />
      <path d="M40 21C40 25 40 28 40 31" stroke={p.white} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** Pimenta spicy */
export function SpicyIllustration(props: IllustrationProps) {
  return (
    <svg {...sharedProps} {...props}>
      {/* Corpo da pimenta */}
      <path
        d="M24 23C24 17.48 28.48 13 34 13C39.52 13 44 17.48 44 23C44 26.52 42.17 29.62 39.41 31.38C42.52 33.15 44.63 36.51 44.63 40.37C44.63 46.24 39.87 51 34 51C22.95 51 18 43.54 18 34C18 28.3 20.22 24.81 24 23Z"
        fill={p.outline} stroke={p.ink} strokeWidth="2.2"
        strokeLinecap="round" strokeLinejoin="round"
      />
      {/* Cabo */}
      <path d="M30 14C30 10.13 33.13 7 37 7C40.87 7 44 10.13 44 14"
        stroke={p.medium} strokeWidth="2.4" strokeLinecap="round"
      />
      {/* Brilho interno */}
      <path d="M25 34C27.33 31.11 31.69 28.22 37 28"
        stroke={p.white} strokeWidth="2.2" strokeLinecap="round"
      />
      {/* Detalhe */}
      <circle cx="29" cy="39" r="2.4" fill={p.accent} />
    </svg>
  );
}

/** Xícara de café com vapor */
export function CoffeeIllustration(props: IllustrationProps) {
  return (
    <svg {...sharedProps} {...props}>
      {/* Vapor */}
      <path d="M23 14C23 17 21 18.5 21 21" stroke={p.outline} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M31 12C31 16 29 18 29 21" stroke={p.outline} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M39 14C39 17 37 18.5 37 21" stroke={p.outline} strokeWidth="2.4" strokeLinecap="round" />
      {/* Xícara */}
      <path
        d="M16 24H42V38C42 45.18 36.18 51 29 51C21.82 51 16 45.18 16 38V24Z"
        fill={p.light} stroke={p.ink} strokeWidth="2.2"
        strokeLinecap="round" strokeLinejoin="round"
      />
      {/* Alça */}
      <path d="M42 27H46C49.31 27 52 29.69 52 33C52 36.31 49.31 39 46 39H42"
        stroke={p.ink} strokeWidth="2.2" strokeLinecap="round"
      />
      {/* Detalhe do café */}
      <path d="M20 31H38" stroke={p.accent} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M22 36H34" stroke={p.outline} strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

/** Bandeja vazia — estado vazio / sem resultados */
export function EmptyTrayIllustration(props: IllustrationProps) {
  return (
    <svg {...sharedProps} {...props}>
      {/* Base */}
      <path d="M12 46H52" stroke={p.ink} strokeWidth="2.4" strokeLinecap="round" />
      {/* Prato */}
      <path
        d="M18 46C18 36.06 24.72 28 33 28C41.28 28 48 36.06 48 46"
        fill={p.light} stroke={p.ink} strokeWidth="2.2"
        strokeLinecap="round" strokeLinejoin="round"
      />
      {/* Tampa */}
      <path d="M26 28C26 21.37 31.37 16 38 16C44.63 16 50 21.37 50 28"
        stroke={p.ink} strokeWidth="2.2" strokeLinecap="round"
      />
      {/* Puxador */}
      <circle cx="38" cy="16" r="3.5" fill={p.accent} stroke={p.ink} strokeWidth="2" />
      {/* Ornamentos esquerda */}
      <path d="M19 21L17 16" stroke={p.medium} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M13 26L8 24" stroke={p.medium} strokeWidth="2.4" strokeLinecap="round" />
      {/* Ornamentos direita */}
      <path d="M52 22L56 18" stroke={p.outline} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M53 30H58" stroke={p.outline} strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}
