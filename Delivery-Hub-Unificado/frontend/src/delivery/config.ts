/**
 * Configuração central da plataforma.
 * A API usa o mesmo site; em desenvolvimento, o Vite encaminha /api ao backend.
 * Em produção, configure o reverse proxy para encaminhar /api ao backend.
 */
export const APP_NAME = 'Brisa Delivery';
export const APP_TAGLINE = 'Seu parceiro da fome';
export const API_URL: string = (import.meta.env.VITE_API_URL ?? '/api/v1').replace(/\/$/, '');
export const API_CONFIGURADA = true;

/** Taxas exibidas apenas como rótulo; os valores reais vêm da API. */
export const MOEDA = 'BRL';
export const LOCALE = 'pt-BR';
