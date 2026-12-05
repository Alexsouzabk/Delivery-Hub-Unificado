export type EntregadorScreen =
  | 'splash' | 'boas-vindas' | 'login'
  | 'cadastro-dados' | 'cadastro-sms' | 'cadastro-senha' | 'cadastro-tipo' | 'cadastro-regiao'
  | 'cadastro-veiculo' | 'cadastro-foto-doc' | 'cadastro-foto-rosto' | 'cadastro-banco' | 'cadastro-analise'
  | 'home' | 'corridas' | 'entrega-ativa' | 'historico' | 'ganhos' | 'perfil' | 'suporte' | 'reenviar-docs';

export type Veiculo = 'bicicleta' | 'moto' | 'patinete' | 'carro' | 'ebike';
export type TipoEntrega = 'nuvem' | 'fixo';
export type StatusEntregador = 'online' | 'offline' | 'em_entrega';
export type EntregaStatus = 'disponivel' | 'aceita' | 'coletando' | 'entregando' | 'concluida' | 'cancelada';
export type StatusCadastro = 'pendente' | 'analise' | 'aprovado' | 'reprovado';

export type Entrega = {
  id: string; codigo: string; restaurante: string; endRestaurante: string;
  cliente: string; endCliente: string; distanciaKm: number; tempoMin: number;
  valor: number; gorjeta: number; itens: string[]; status: EntregaStatus; criadoEm: string;
};

export type Documento = 'doc_frente' | 'doc_verso' | 'selfie';

/** Dados do cadastro em andamento (somente o que o próprio entregador digitou). */
export type CadastroEntregador = {
  nome: string; cpf: string; telefone: string; email: string;
  senha: string; tipoEntrega: TipoEntrega[]; regiao: string; veiculo: Veiculo | '';
  placa: string; cnh: string;
  banco: string; tipoConta: 'corrente' | 'poupanca'; agencia: string; conta: string; digitoConta: string; chavePix: string;
  tokenCadastro: string | null; // devolvido pela API após validar o SMS
};

/** Perfil do entregador autenticado, vindo da API. */
export type PerfilEntregador = {
  id: string; nome: string; cpf: string; telefone: string; email: string;
  veiculo: Veiculo; tipoEntrega: TipoEntrega[]; regiao: string; status: StatusEntregador;
  fotoUrl?: string | null; avaliacao: number | null; totalEntregas: number;
  banco: string; agencia: string; conta: string; digitoConta: string; tipoConta: 'corrente' | 'poupanca';
  cadastroStatus: StatusCadastro; motivoReprovacao?: string | null;
};

export type ResumoGanhos = {
  saldoDisponivel: number; ganhosHoje: number; ganhosSemana: number; ganhosMes: number;
  entregasHoje: number; entregasSemana: number; porDia: { dia: string; valor: number }[];
  ultimosRepasses: { id: string; valor: number; data: string; status: 'pago' | 'agendado' | 'pendente' }[];
};
