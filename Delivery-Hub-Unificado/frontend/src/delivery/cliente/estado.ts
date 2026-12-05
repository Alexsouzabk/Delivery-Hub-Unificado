import { EnderecoCliente, ItemCarrinho, MetodoPagamento } from '../types/dominio';

export type Tela =
  | 'splash' | 'onboarding' | 'entrar' | 'cadastro' | 'telefone' | 'verificar-telefone' | 'esqueci-senha' | 'verifique-email'
  | 'localizacao' | 'endereco' | 'inicio' | 'busca' | 'restaurante' | 'carrinho' | 'pagamento' | 'cartao'
  | 'acompanhar' | 'chat' | 'perfil' | 'pedidos' | 'avaliar' | 'indicar' | 'cupons';

export type Estado = {
  tela: Tela;
  ir: (t: Tela) => void;
  carrinho: ItemCarrinho[];
  setCarrinho: (c: ItemCarrinho[]) => void;
  lojaId: string | null;
  abrirLoja: (id: string) => void;
  endereco: EnderecoCliente | null;
  setEndereco: (e: EnderecoCliente | null) => void;
  cupom: { codigo: string; desconto: number; freteGratis: boolean } | null;
  setCupom: (c: Estado['cupom']) => void;
  metodo: MetodoPagamento;
  setMetodo: (m: MetodoPagamento) => void;
  cartaoId: string | null;
  setCartaoId: (id: string | null) => void;
  pedidoId: string | null;
  setPedidoId: (id: string | null) => void;
  telefoneCadastro: string;
  setTelefoneCadastro: (t: string) => void;
  emailRecuperacao: string;
  setEmailRecuperacao: (e: string) => void;
  sair: () => Promise<void>;
};
