# Brisa Delivery — Design System

**Paleta Azul Institucional · Versão 1.0**

---

## Estrutura de pastas

```
design-system/
├── tokens/
│   ├── colors.css                 → Variáveis CSS de cores (paleta completa)
│   ├── typography.css             → Variáveis de fontes, tamanhos e hierarquia
│   ├── spacing-radius-shadow.css  → Espaçamentos, raios, sombras e transições
│   ├── tailwind-theme.js          → Extensão para Tailwind CSS v3
│   └── tailwind-v4.css            → Configuração @theme para Tailwind CSS v4
│
├── utilities/
│   ├── base.css                   → Reset e estilos globais
│   └── components.css             → Classes reutilizáveis de componentes
│
├── illustrations/
│   ├── food-illustrations.svg     → Sprite SVG (HTML puro / qualquer framework)
│   └── FoodIllustrations.tsx      → Componentes React isolados
│
└── docs/
    └── README.md                  → Este arquivo
```

---

## Paleta de cores

| Token                       | Valor     | Uso                               |
|-----------------------------|-----------|-----------------------------------|
| `--color-primary`           | `#102D50` | Cor âncora da identidade          |
| `--color-institutional`     | `#174B7A` | Botões CTA, links ativos          |
| `--color-medium-blue`       | `#287BB8` | Destaques, ícones, badges         |
| `--color-light-blue`        | `#DCEEFF` | Fundos de chips, inputs, pills    |
| `--color-accent-blue`       | `#58A9E8` | Hover, ornamentos, estrelas       |
| `--color-white`             | `#FFFFFF` | Superfícies, cards                |
| `--color-background`        | `#F4F7FB` | Fundo canvas geral                |
| `--color-text`              | `#1C2938` | Texto principal                   |
| `--color-text-secondary`    | `#718096` | Texto auxiliar, metadados         |
| `--color-borders`           | `#E2EAF2` | Bordas e divisores suaves         |

---

## Como integrar em qualquer projeto

### CSS puro

```html
<!-- No <head> do HTML -->
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet">
```

```css
/* No seu arquivo CSS principal */
@import "./design-system/tokens/colors.css";
@import "./design-system/tokens/typography.css";
@import "./design-system/tokens/spacing-radius-shadow.css";
@import "./design-system/utilities/base.css";
@import "./design-system/utilities/components.css";
```

---

### Tailwind CSS v3

```js
// tailwind.config.js
const { brisaTheme } = require("./design-system/tokens/tailwind-theme.js");

module.exports = {
  content: ["./src/**/*.{js,ts,jsx,tsx,html}"],
  theme: {
    extend: brisaTheme,
  },
};
```

```css
/* globals.css */
@import "./design-system/tokens/colors.css";
@import "./design-system/tokens/typography.css";
@import "./design-system/tokens/spacing-radius-shadow.css";
@import "./design-system/utilities/base.css";
@tailwind base;
@tailwind components;
@tailwind utilities;
```

---

### Tailwind CSS v4

```css
/* globals.css */
@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap");
@import "tailwindcss";
@import "./design-system/tokens/colors.css";
@import "./design-system/tokens/typography.css";
@import "./design-system/tokens/spacing-radius-shadow.css";
@import "./design-system/tokens/tailwind-v4.css";
@import "./design-system/utilities/base.css";
@import "./design-system/utilities/components.css";
```

---

### React / Next.js

```tsx
// _app.tsx ou layout.tsx
import "../design-system/tokens/colors.css";
import "../design-system/tokens/typography.css";
import "../design-system/tokens/spacing-radius-shadow.css";
import "../design-system/utilities/base.css";
import "../design-system/utilities/components.css";
```

```tsx
// Importação de ilustrações
import { BurgerIllustration, PizzaIllustration } from "../design-system/illustrations/FoodIllustrations";

export function CategoryGrid() {
  return (
    <div className="flex gap-4">
      <BurgerIllustration className="w-12 h-12" />
      <PizzaIllustration className="w-12 h-12" />
    </div>
  );
}
```

---

### SVG Sprite (HTML puro)

```html
<!-- Inclua o sprite invisível no início do <body> -->
<object data="./design-system/illustrations/food-illustrations.svg"
        style="display:none" type="image/svg+xml"></object>

<!-- Use os símbolos onde quiser -->
<svg width="48" height="48" aria-label="Burger">
  <use href="./design-system/illustrations/food-illustrations.svg#burger" />
</svg>

<svg width="48" height="48" aria-label="Pizza">
  <use href="./design-system/illustrations/food-illustrations.svg#pizza" />
</svg>
```

**IDs disponíveis no sprite:**
- `#burger`
- `#pizza`
- `#noodles`
- `#veggie`
- `#spicy`
- `#coffee`
- `#empty-tray`

---

## Classes de componente prontas

### Cards

```html
<div class="card">Card padrão — branco com sombra suave</div>
<div class="card-sm">Card compacto — para listas</div>
<div class="card-dark">Card escuro — para banners</div>
<div class="card-alt">Card azul claro — alternativo</div>
```

### Botões

```html
<button class="btn btn-primary">Pedir agora</button>
<button class="btn btn-secondary">Ver mais</button>
<button class="btn btn-accent">Destaque</button>
<button class="btn btn-on-dark">Sobre fundo escuro</button>
<button class="btn btn-icon">
  <svg><!-- ícone --></svg>
</button>
```

### Badges

```html
<span class="badge badge-primary">Institucional</span>
<span class="badge badge-accent">Destaque</span>
<span class="badge badge-light">Suave</span>
<span class="badge badge-success">Entrega grátis</span>
<span class="badge badge-warning">Aviso</span>
<span class="badge badge-error">Erro</span>
<span class="badge badge-rating">★ 4.9</span>
```

### Input de busca

```html
<label class="input-wrap">
  <svg><!-- ícone de busca --></svg>
  <input type="text" placeholder="Buscar..." />
</label>
```

### Filtros

```html
<button class="filter-pill">Todos</button>
<button class="filter-pill active">Próximos</button>
<button class="filter-pill">Entrega grátis</button>
```

### Tipografia

```html
<h1 class="text-hero">Título hero</h1>
<h2 class="text-screen-title">Título de tela</h2>
<h3 class="text-section-title">Título de seção</h3>
<h4 class="text-card-title">Título de card</h4>
<span class="text-label">LABEL UPPERCASE</span>
<p class="text-body">Corpo de texto...</p>
<small class="text-meta">Metadado secundário</small>
```

### Skeletons

```html
<div class="skeleton skeleton-title" style="width: 200px"></div>
<div class="skeleton skeleton-text" style="width: 140px"></div>
<div class="skeleton skeleton-card"></div>
<div class="skeleton skeleton-thumb"></div>
```

---

## Tipografia

| Variante      | Família            | Tamanho | Peso      | Uso                        |
|---------------|--------------------|---------|-----------|----------------------------|
| Hero          | Plus Jakarta Sans  | 32px    | 800       | Títulos de tela principal  |
| Screen Title  | Plus Jakarta Sans  | 28px    | 800       | Cabeçalhos de rota         |
| Section Title | Plus Jakarta Sans  | 18px    | 700       | Títulos de seção           |
| Card Title    | Plus Jakarta Sans  | 20px    | 700       | Nome de restaurante        |
| Body          | Inter              | 15px    | 400       | Descrições                 |
| Label         | Inter              | 11px    | 600 · UPP | Categorias, chips          |
| Meta          | Inter              | 13px    | 500       | Horário, avaliação, taxa   |

---

## Sombras

Todas as sombras usam a cor primária `#102D50` (azul-marinho) no lugar
de preto puro, mantendo coerência com a identidade de marca.

| Token              | Uso                                  |
|--------------------|--------------------------------------|
| `--shadow-sm`      | Card em repouso                      |
| `--shadow-md`      | Card com hover                       |
| `--shadow-lg`      | Card em destaque / floating          |
| `--shadow-xl`      | Modal, bottom sheet                  |
| `--shadow-2xl`     | Elemento hero / banner principal     |
| `--shadow-focus`   | Foco de acessibilidade (ring azul)   |

---

## Licença

Design system proprietário.
Para uso em projetos Brisa Delivery e produtos derivados.
