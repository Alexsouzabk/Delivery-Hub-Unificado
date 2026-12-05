import { CadastroEntregador, Entrega, EntregadorScreen, PerfilEntregador } from '../types/entregador';

export type Ctx = {
  ir: (t: EntregadorScreen) => void;
  cadastro: CadastroEntregador;
  atualizarCadastro: (p: Partial<CadastroEntregador>) => void;
  perfil: PerfilEntregador | null;
  setPerfil: (p: PerfilEntregador | null) => void;
  recarregarPerfil: () => void;
  entregaAtiva: Entrega | null;
  setEntregaAtiva: (e: Entrega | null) => void;
  aoEntrar: () => void;
  sairDaConta: () => Promise<void>;
  aoSairDoApp: () => void;
};

export const cadastroVazio: CadastroEntregador = {
  nome: '', cpf: '', telefone: '', email: '', senha: '', tipoEntrega: [], regiao: '', veiculo: '', placa: '', cnh: '',
  banco: '', tipoConta: 'corrente', agencia: '', conta: '', digitoConta: '', chavePix: '', tokenCadastro: null,
};
