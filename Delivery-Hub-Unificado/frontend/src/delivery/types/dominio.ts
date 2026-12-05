/* Tipos de domínio compartilhados entre cliente, lojista, entregador e admin.
   Todos os valores monetários são números em reais (ex.: 12.5 = R$ 12,50). */

export type StatusPedido =
  | 'pendente' | 'confirmado' | 'preparando' | 'pronto' | 'saiu_entrega' | 'entregue' | 'cancelado';

export type StatusPagamento = 'pago' | 'pendente' | 'falhou';
export type MetodoPagamento = 'pix' | 'cartao_app' | 'dinheiro_loja' | 'cartao_loja';

export type ItemPedido = { produtoId: string; nome: string; quantidade: number; precoUnitario: number };

export type Pedido = {
  id: string;
  codigo: string;
  lojaId: string;
  lojaNome: string;
  clienteNome: string;
  clienteTelefone: string;
  enderecoEntrega: string;
  itens: ItemPedido[];
  valorItens: number;
  taxaEntrega: number;
  desconto: number;
  total: number;
  status: StatusPedido;
  metodoPagamento: MetodoPagamento;
  statusPagamento: StatusPagamento;
  criadoEm: string;
  previsaoMin: number | null;
  observacoes?: string;
  entregador?: { nome: string; telefone: string } | null;
};

export type Categoria = { id: string; nome: string; icone: string; totalProdutos: number };

export type Produto = {
  id: string;
  nome: string;
  descricao: string;
  preco: number;
  precoOriginal?: number | null;
  categoriaId: string;
  icone: string;
  imagemUrl?: string | null;
  disponivel: boolean;
  destaque: boolean;
  nota: number | null;
  totalVendas: number;
  estoque: number;
  tempoPreparoMin: number;
};

export type TipoCupom = 'percentual' | 'valor_fixo' | 'frete_gratis';
export type Cupom = {
  id: string; codigo: string; tipo: TipoCupom; valor: number; pedidoMinimo: number;
  limiteUso: number; usos: number; validoDe: string; validoAte: string; ativo: boolean;
};

export type Avaliacao = {
  id: string; clienteNome: string; nota: number; comentario: string;
  criadoEm: string; itens: string; resposta?: string | null;
};

export type Endereco = {
  cep: string; logradouro: string; numero: string; complemento?: string;
  bairro: string; cidade: string; uf: string;
};

export type DadosBancarios = {
  banco: string; tipoConta: 'corrente' | 'poupanca'; agencia: string; conta: string; digito: string; chavePix?: string;
};

export type Loja = {
  id: string; nome: string; descricao: string; culinaria: string;
  telefone: string; email: string; cnpj: string; endereco: Endereco;
  horaAbertura: string; horaFechamento: string; tempoEntregaMin: number;
  taxaEntrega: number; pedidoMinimo: number; icone: string; logoUrl?: string | null; capaUrl?: string | null;
  nota: number | null; totalAvaliacoes: number; aberta: boolean; aceitandoPedidos: boolean;
  dadosBancarios: DadosBancarios;
};

export type ResumoFinanceiro = {
  periodoInicio: string; periodoFim: string;
  totalBruto: number; vendasConcluidas: number; vendasCanceladas: number;
  repasseHoje: number; repasseAgendado: number; proximoRepasse: string | null;
  comissaoPercentual: number; comissaoValor: number;
  taxaTransacaoPercentual: number; taxaTransacaoValor: number;
  recebidoNaLoja: number; recebidoNaLojaQtd: number; outrosLancamentos: number;
  valorLiquido: number; statusRepasse: 'agendado' | 'pago' | 'pendente' | null; pagoEm: string | null;
};

export type Funil = { visitas: number; visualizacoes: number; sacola: number; revisao: number; concluidos: number };

export type Desempenho = {
  totalVendas: number; valorTotal: number; ticketMedio: number; novosClientes: number;
  horarios: { faixa: string; vendas: number }[];
  pagamentos: { metodo: string; vendas: number }[];
  funil: Funil;
  maisVendidos: { produtoId: string; nome: string; quantidade: number }[];
  tempoMedioPreparoMin: number | null; taxaCancelamento: number | null;
};

export type Pagina<T> = { itens: T[]; total: number };

/* ── App do cliente ─────────────────────────────────────────────── */
export type RestauranteResumo = {
  id: string; nome: string; culinaria: string; icone: string; capaUrl?: string | null;
  nota: number | null; totalAvaliacoes: number; tempoMin: number; taxaEntrega: number; distanciaKm?: number | null; bairro?: string;
};
export type ItemCarrinho = { produtoId: string; lojaId: string; nome: string; preco: number; quantidade: number; icone: string; nota: number | null };
export type EnderecoCliente = Endereco & { id: string; apelido: 'Casa' | 'Trabalho' | 'Hotel' | 'Outro'; referencia?: string; latitude?: number; longitude?: number };
export type CartaoSalvo = { id: string; bandeira: string; final: string; titular: string; validade: string };
export type CupomCliente = { id: string; codigo: string; titulo: string; descricao: string; validoAte: string; tipo: TipoCupom; valor: number };
export type MensagemChat = { id: string; texto: string; de: 'cliente' | 'entregador'; criadoEm: string };
export type Acompanhamento = {
  pedidoId: string; codigo: string; status: StatusPedido; previsaoMin: number | null;
  etapas: { rotulo: string; concluida: boolean }[];
  entregador: { nome: string; telefone: string; fotoUrl?: string | null } | null;
  /** Código de 5 dígitos: só vem depois que o entregador retira o pedido. */
  codigoEntrega?: string | null;
};
export type PerfilCliente = { id: string; nome: string; email: string; telefone: string; fotoUrl?: string | null; codigoIndicacao?: string };
export type ResumoPedidoCliente = {
  id: string; codigo: string; lojaNome: string; lojaIcone: string; itensResumo: string;
  total: number; status: StatusPedido; criadoEm: string; avaliado: boolean;
};
