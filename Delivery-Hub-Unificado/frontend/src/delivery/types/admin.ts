export type MetricasAdmin = {
  gmv: number; comissaoLiquida: number; lojasAtivas: number; entregadoresOnline: number;
  pedidosPorDia: { dia: string; pedidos: number }[];
  topLojas: { lojaId: string; nome: string; repasse: number }[];
};
export type LojaAdmin = {
  id: string; nome: string; cnpj: string; cidade: string; status: 'ativo' | 'suspenso' | 'pendente';
  vendasMes: number; comissaoPercentual: number;
};
export type NovaLojaAdmin = { nome: string; cnpj: string; email: string; telefone: string; cidade: string; comissaoPercentual: number };
export type ConfigComissoes = { comissaoPadrao: number; taxaTransacaoCartao: number; remuneracaoEntregadorKm: { seco: number; chuva: number } };
export type RepasseAdmin = { id: string; lojaNome: string; valor: number; previstoPara: string; status: 'pendente' | 'agendado' | 'pago' };
export type ResumoRepasses = { proximaRodada: string | null; totalPendente: number; itens: RepasseAdmin[] };
