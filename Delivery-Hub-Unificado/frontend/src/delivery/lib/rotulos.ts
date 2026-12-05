import { MetodoPagamento, StatusPedido, TipoCupom } from '../types/dominio';

export const rotuloStatusPedido: Record<StatusPedido, string> = {
  pendente: 'Pendente', confirmado: 'Confirmado', preparando: 'Preparando', pronto: 'Pronto',
  saiu_entrega: 'Saiu para entrega', entregue: 'Entregue', cancelado: 'Cancelado',
};
export const tomStatusPedido: Record<StatusPedido, 'amarelo' | 'azul' | 'laranja' | 'roxo' | 'verde' | 'vermelho'> = {
  pendente: 'amarelo', confirmado: 'azul', preparando: 'laranja', pronto: 'roxo', saiu_entrega: 'azul', entregue: 'verde', cancelado: 'vermelho',
};
export const proximoStatus: Partial<Record<StatusPedido, StatusPedido>> = {
  pendente: 'confirmado', confirmado: 'preparando', preparando: 'pronto', pronto: 'saiu_entrega', saiu_entrega: 'entregue',
};
export const rotuloAvancar: Partial<Record<StatusPedido, string>> = {
  pendente: 'Confirmar', confirmado: 'Iniciar preparo', preparando: 'Marcar pronto', pronto: 'Saiu para entrega', saiu_entrega: 'Marcar entregue',
};
export const rotuloPagamento: Record<MetodoPagamento, string> = {
  pix: 'PIX', cartao_app: 'Cartão (pelo app)', dinheiro_loja: 'Dinheiro na entrega', cartao_loja: 'Cartão na entrega',
};
export const rotuloCupom: Record<TipoCupom, string> = { percentual: 'Percentual', valor_fixo: 'Valor fixo', frete_gratis: 'Frete grátis' };

/** Chaves de ícone de comida (traduzidas para Lucide em ui/icones). */
export const ICONES_COMIDA = ['prato','pizza','hamburguer','sanduiche','japonesa','frutos-do-mar','carne','frango','vegana','salada','sopa','massa','acai','donut','doce','padaria','cafe-da-manha','cafe','cerveja','vinho','bebida','pipoca','mexicana','arabe'];
