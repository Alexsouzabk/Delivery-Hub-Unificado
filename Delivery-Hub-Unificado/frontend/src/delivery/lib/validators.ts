import { somenteDigitos } from './format';

/** Cada validador devolve `null` quando válido ou a mensagem de erro em português. */
export type Validador<T = string> = (valor: T) => string | null;

/* ── Documentos ────────────────────────────────────────────────── */
export const cpfValido = (cpf: string): boolean => {
  const d = somenteDigitos(cpf);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const calc = (base: number) => {
    let soma = 0;
    for (let i = 0; i < base; i++) soma += Number(d[i]) * (base + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(d[9]) && calc(10) === Number(d[10]);
};

export const cnpjValido = (cnpj: string): boolean => {
  const d = somenteDigitos(cnpj);
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const calc = (tam: number) => {
    const pesos = tam === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const soma = pesos.reduce((s, p, i) => s + Number(d[i]) * p, 0);
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
};

export const cnhValida = (cnh: string): boolean => {
  const d = somenteDigitos(cnh);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  let soma = 0, seq = 9;
  for (let i = 0; i < 9; i++) soma += Number(d[i]) * seq--;
  let dv1 = soma % 11; let desc = 0;
  if (dv1 >= 10) { dv1 = 0; desc = 2; }
  soma = 0; seq = 1;
  for (let i = 0; i < 9; i++) soma += Number(d[i]) * seq++;
  let dv2 = (soma % 11) - desc;
  if (dv2 < 0) dv2 += 11;
  if (dv2 >= 10) dv2 = 0;
  return dv1 === Number(d[9]) && dv2 === Number(d[10]);
};

/** Algoritmo de Luhn para números de cartão. */
export const cartaoValido = (num: string): boolean => {
  const d = somenteDigitos(num);
  if (d.length < 13 || d.length > 19) return false;
  let soma = 0, alt = false;
  for (let i = d.length - 1; i >= 0; i--) {
    let n = Number(d[i]);
    if (alt) { n *= 2; if (n > 9) n -= 9; }
    soma += n; alt = !alt;
  }
  return soma % 10 === 0;
};

export const validadeCartaoValida = (mmaa: string): boolean => {
  const d = somenteDigitos(mmaa);
  if (d.length !== 4) return false;
  const mes = Number(d.slice(0, 2)); const ano = 2000 + Number(d.slice(2));
  if (mes < 1 || mes > 12) return false;
  const fim = new Date(ano, mes, 0, 23, 59, 59);
  return fim.getTime() >= Date.now();
};

export const placaValida = (p: string) => /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(p.toUpperCase().replace(/[^A-Z0-9]/g, ''));

export const emailValido = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim());

export const telefoneValido = (t: string) => {
  const d = somenteDigitos(t);
  if (d.length === 11) return /^[1-9]{2}9\d{8}$/.test(d);
  if (d.length === 10) return /^[1-9]{2}[2-5]\d{7}$/.test(d);
  return false;
};

export const cepValido = (c: string) => somenteDigitos(c).length === 8;

export const chavePixValida = (chave: string): boolean => {
  const c = chave.trim();
  if (emailValido(c)) return true;
  if (/^\+55\d{10,11}$/.test(c)) return true;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(c)) return true;
  const d = somenteDigitos(c);
  return (d.length === 11 && cpfValido(d)) || (d.length === 14 && cnpjValido(d));
};

/* ── Senha ─────────────────────────────────────────────────────── */
export const requisitosSenha = (s: string) => [
  { rotulo: 'Mínimo de 8 caracteres', ok: s.length >= 8 },
  { rotulo: '1 letra maiúscula', ok: /[A-Z]/.test(s) },
  { rotulo: '1 letra minúscula', ok: /[a-z]/.test(s) },
  { rotulo: '1 número', ok: /\d/.test(s) },
];
export const senhaForte = (s: string) => requisitosSenha(s).every(r => r.ok);

/* ── Regras de conta bancária por banco (dígitos do número da conta) ── */
export const regrasConta: Record<string, { corrente: number; poupanca: number | null }> = {
  'Banco do Brasil': { corrente: 8, poupanca: 8 },
  'Itaú': { corrente: 5, poupanca: null },
  'Bradesco': { corrente: 7, poupanca: 7 },
  'Santander': { corrente: 8, poupanca: 8 },
  'Caixa Econômica Federal': { corrente: 11, poupanca: 11 },
  'Nubank': { corrente: 7, poupanca: null },
};

/* ── Validadores de campo reutilizáveis ────────────────────────── */
export const v = {
  obrigatorio: (msg = 'Campo obrigatório'): Validador => x => (x.trim() ? null : msg),
  min: (n: number, msg?: string): Validador => x => (x.trim().length >= n ? null : msg ?? `Mínimo de ${n} caracteres`),
  max: (n: number, msg?: string): Validador => x => (x.trim().length <= n ? null : msg ?? `Máximo de ${n} caracteres`),
  nomeCompleto: (): Validador => x => (x.trim().split(/\s+/).length >= 2 && x.trim().length >= 5 ? null : 'Informe nome e sobrenome'),
  email: (): Validador => x => (emailValido(x) ? null : 'E-mail inválido'),
  cpf: (): Validador => x => (cpfValido(x) ? null : 'CPF inválido'),
  cnpj: (): Validador => x => (cnpjValido(x) ? null : 'CNPJ inválido'),
  telefone: (): Validador => x => (telefoneValido(x) ? null : 'Telefone inválido. Use DDD + número'),
  cep: (): Validador => x => (cepValido(x) ? null : 'CEP inválido'),
  senha: (): Validador => x => (senhaForte(x) ? null : 'A senha não atende aos requisitos'),
  placa: (): Validador => x => (placaValida(x) ? null : 'Placa inválida'),
  cnh: (): Validador => x => (cnhValida(x) ? null : 'CNH inválida'),
  cartao: (): Validador => x => (cartaoValido(x) ? null : 'Número de cartão inválido'),
  validade: (): Validador => x => (validadeCartaoValida(x) ? null : 'Validade inválida ou vencida'),
  cvv: (): Validador => x => (/^\d{3,4}$/.test(x) ? null : 'CVV inválido'),
  pix: (): Validador => x => (chavePixValida(x) ? null : 'Chave PIX inválida'),
  numeroPositivo: (msg = 'Informe um valor maior que zero'): Validador => x => {
    const n = Number(x.replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? null : msg;
  },
  inteiroNaoNegativo: (msg = 'Informe um número inteiro (0 ou mais)'): Validador => x =>
    /^\d+$/.test(x.trim()) ? null : msg,
};

export type Regras<T> = { [K in keyof T]?: Validador<T[K] & string>[] };
export type Erros<T> = Partial<Record<keyof T, string>>;

/** Executa as regras e devolve só os erros (objeto vazio = formulário válido). */
export function validar<T extends Record<string, unknown>>(valores: T, regras: Regras<T>): Erros<T> {
  const erros: Erros<T> = {};
  (Object.keys(regras) as (keyof T)[]).forEach(campo => {
    for (const regra of regras[campo] ?? []) {
      const msg = (regra as Validador)(String(valores[campo] ?? ''));
      if (msg) { erros[campo] = msg; break; }
    }
  });
  return erros;
}
export const semErros = (e: object) => Object.keys(e).length === 0;
