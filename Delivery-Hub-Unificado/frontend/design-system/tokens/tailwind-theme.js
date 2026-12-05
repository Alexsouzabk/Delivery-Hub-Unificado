/**
 * ═══════════════════════════════════════════════════════════════
 *  DESIGN SYSTEM — TAILWIND THEME EXTENSION
 *  Brisa Delivery · Configuração para Tailwind CSS v3
 * ───────────────────────────────────────────────────────────────
 *  Uso no tailwind.config.js:
 *
 *    const { brisaTheme } = require("./design-system/tokens/tailwind-theme.js");
 *
 *    module.exports = {
 *      content: ["./src/**\/*.{js,ts,jsx,tsx}"],
 *      theme: {
 *        extend: brisaTheme,
 *      },
 *      plugins: [],
 *    };
 *
 *  Para Tailwind CSS v4, consulte tailwind-v4.css nesta pasta.
 * ═══════════════════════════════════════════════════════════════
 */

const brisaTheme = {
  colors: {
    brisa: {
      /* Paleta base */
      navy:          "#102D50",   // azul-marinho principal
      institutional: "#174B7A",   // azul institucional
      medium:        "#287BB8",   // azul médio
      light:         "#DCEEFF",   // azul claro
      accent:        "#58A9E8",   // azul de destaque
      white:         "#FFFFFF",   // branco
      bg:            "#F4F7FB",   // fundo canvas
      text:          "#1C2938",   // texto principal
      secondary:     "#718096",   // texto secundário
      border:        "#E2EAF2",   // bordas
    },
    /* Estados */
    state: {
      success:    "#287BB8",
      successBg:  "#DCEEFF",
      warning:    "#E8A958",
      warningBg:  "#FEF7E6",
      error:      "#D95757",
      errorBg:    "#FDEAEA",
    },
  },

  fontFamily: {
    display: ["Plus Jakarta Sans", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
    body:    ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
    mono:    ["JetBrains Mono", "Fira Code", "ui-monospace", "monospace"],
  },

  fontSize: {
    "2xs": ["0.6875rem", { lineHeight: "1rem" }],       // 11px
    xs:    ["0.8125rem", { lineHeight: "1.25rem" }],     // 13px
    sm:    ["0.9375rem", { lineHeight: "1.5rem" }],      // 15px
    base:  ["1rem",      { lineHeight: "1.6rem" }],      // 16px
    lg:    ["1.125rem",  { lineHeight: "1.6rem" }],      // 18px
    xl:    ["1.25rem",   { lineHeight: "1.75rem" }],     // 20px
    "2xl": ["1.5rem",    { lineHeight: "2rem" }],        // 24px
    "3xl": ["1.75rem",   { lineHeight: "2.1rem" }],      // 28px
    "4xl": ["2rem",      { lineHeight: "2.2rem" }],      // 32px
    "5xl": ["2.25rem",   { lineHeight: "2.5rem" }],      // 36px
  },

  borderRadius: {
    none:   "0px",
    xs:     "6px",
    sm:     "10px",
    md:     "16px",
    lg:     "22px",
    xl:     "28px",
    "2xl":  "36px",
    full:   "9999px",
  },

  boxShadow: {
    "brisa-xs": "0 2px 8px rgba(16, 45, 80, 0.04)",
    "brisa-sm": "0 8px 22px rgba(16, 45, 80, 0.05)",
    "brisa-md": "0 16px 38px rgba(16, 45, 80, 0.08)",
    "brisa-lg": "0 24px 56px rgba(16, 45, 80, 0.12)",
    "brisa-xl": "0 36px 80px rgba(16, 45, 80, 0.18)",
    "brisa-focus": "0 0 0 4px rgba(88, 169, 232, 0.28)",
  },

  transitionTimingFunction: {
    spring: "cubic-bezier(0.34, 1.56, 0.64, 1)",
    smooth: "cubic-bezier(0.25, 0.46, 0.45, 0.94)",
  },
};

module.exports = { brisaTheme };
