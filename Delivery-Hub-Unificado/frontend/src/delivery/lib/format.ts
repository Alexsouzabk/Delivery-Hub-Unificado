import { LOCALE, MOEDA } from '../config';

export const somenteDigitos = (v: string) => v.replace(/\D/g, '');

export const moeda = (v: number | null | undefined) =>
  new Intl.NumberFormat(LOCALE, { style: 'currency', currency: MOEDA }).format(v ?? 0);

export const numero = (v: number | null | undefined) =>
  new Intl.NumberFormat(LOCALE).format(v ?? 0);

export const percentual = (v: number | null | undefined, casas = 1) =>
  `${new Intl.NumberFormat(LOCALE, { minimumFractionDigits: casas, maximumFractionDigits: casas }).format(v ?? 0)}%`;

export const dataCurta = (iso?: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '—' : d.toLocaleDateString(LOCALE);
};

export const horaCurta = (iso?: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '—' : d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
};

export const dataHora = (iso?: string | null) =>
  iso ? `${dataCurta(iso)} às ${horaCurta(iso)}` : '—';

/** Converte texto digitado ("1.234,56") em número. Retorna NaN se inválido. */
export const parseMoeda = (v: string): number => {
  const limpo = v.replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.');
  return limpo === '' ? NaN : Number(limpo);
};

/* ── Máscaras de entrada ───────────────────────────────────────── */
export const mascaraCPF = (v: string) =>
  somenteDigitos(v).slice(0, 11)
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');

export const mascaraCNPJ = (v: string) =>
  somenteDigitos(v).slice(0, 14)
    .replace(/(\d{2})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1/$2')
    .replace(/(\d{4})(\d{1,2})$/, '$1-$2');

export const mascaraTelefone = (v: string) => {
  const d = somenteDigitos(v).slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
};

export const mascaraCEP = (v: string) =>
  somenteDigitos(v).slice(0, 8).replace(/(\d{5})(\d)/, '$1-$2');

export const mascaraCartao = (v: string) =>
  somenteDigitos(v).slice(0, 16).replace(/(.{4})/g, '$1 ').trim();

export const mascaraValidade = (v: string) =>
  somenteDigitos(v).slice(0, 4).replace(/(\d{2})(\d)/, '$1/$2');

export const mascaraPlaca = (v: string) =>
  v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7);

export const iniciais = (nome: string) =>
  nome.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() ?? '').join('') || '?';
