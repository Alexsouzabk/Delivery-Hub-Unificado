import { BookOpenText, ChartNoAxesCombined, ChefHat, LayoutDashboard, LayoutGrid, MessageSquareQuote, ReceiptText, Settings2, Store, TicketPercent, Wallet } from 'lucide-react';
import { useEffect, useState } from 'react';
import PainelShell, { ItemMenu } from '../painel/PainelShell';
import LoginPainel from '../painel/LoginPainel';
import { useSessao } from '../lib/useSessao';
import { useAsync } from '../lib/useAsync';
import { alterarStatusLoja, listarPedidos, obterLoja } from '../services/lojista';
import { Loja } from '../types/dominio';
import { API_CONFIGURADA } from '../config';
import { Carga, Selo } from '../ui';
import Inicio from './paginas/Inicio';
import Pedidos from './paginas/Pedidos';
import Desempenho from './paginas/Desempenho';
import Financeiro from './paginas/Financeiro';
import Cardapio from './paginas/Cardapio';
import Categorias from './paginas/Categorias';
import Promocoes from './paginas/Promocoes';
import Avaliacoes from './paginas/Avaliacoes';
import Configuracoes from './paginas/Configuracoes';

export type PaginaLojista = 'inicio' | 'pedidos' | 'desempenho' | 'financeiro' | 'cardapio' | 'categorias' | 'promocoes' | 'avaliacoes' | 'configuracoes';

const menu: ItemMenu<PaginaLojista>[] = [
  { id: 'inicio', rotulo: 'Início', icone: LayoutDashboard },
  { id: 'pedidos', rotulo: 'Pedidos', icone: ReceiptText },
  { id: 'desempenho', rotulo: 'Desempenho', icone: ChartNoAxesCombined },
  { id: 'financeiro', rotulo: 'Financeiro', icone: Wallet },
  { id: 'cardapio', rotulo: 'Cardápio', icone: BookOpenText },
  { id: 'categorias', rotulo: 'Categorias', icone: LayoutGrid },
  { id: 'promocoes', rotulo: 'Promoções', icone: TicketPercent },
  { id: 'avaliacoes', rotulo: 'Avaliações', icone: MessageSquareQuote },
  { id: 'configuracoes', rotulo: 'Configurações', icone: Settings2 },
];

export type PropsPagina = { loja: Loja | null; navegar: (p: PaginaLojista) => void; aoAtualizarLoja: (l: Loja) => void };

export default function LojistaApp({ aoSair }: { aoSair: () => void }) {
  const { logado, aoEntrar, sair } = useSessao('lojista');
  const [pagina, setPagina] = useState<PaginaLojista>('inicio');
  const lojaReq = useAsync<Loja | null>(s => (logado ? obterLoja(s) : Promise.resolve(null)), [logado], null);
  const [novos, setNovos] = useState(0);

  // Contador de pedidos novos (consulta periódica; sem WebSocket para não depender de infraestrutura extra)
  useEffect(() => {
    if (!logado || !API_CONFIGURADA) return;
    let ativo = true;
    const buscar = () => listarPedidos({ status: 'pendente' }).then(p => { if (ativo) setNovos(p.length); }).catch(() => {});
    buscar();
    const t = setInterval(buscar, 30000);
    return () => { ativo = false; clearInterval(t); };
  }, [logado]);

  if (!logado) {
    return <LoginPainel perfil="lojista" titulo="Painel do Restaurante" subtitulo="Gerencie seu negócio" icone={ChefHat} aoEntrar={aoEntrar} aoVoltar={aoSair} />;
  }

  const loja = lojaReq.data;
  const alternarAceitando = async () => {
    if (!loja) return;
    try { lojaReq.setData(await alterarStatusLoja({ aceitandoPedidos: !loja.aceitandoPedidos })); } catch { /* o painel de Configurações mostra o erro detalhado */ }
  };

  const props: PropsPagina = { loja, navegar: setPagina, aoAtualizarLoja: l => lojaReq.setData(l) };
  const titulo = menu.find(m => m.id === pagina)!.rotulo;

  return (
    <PainelShell
      marca={loja?.nome ?? 'Meu restaurante'} subtitulo={loja ? `${loja.endereco.cidade}/${loja.endereco.uf}` : 'Painel do lojista'}
      icone={Store} itens={menu} ativo={pagina} aoNavegar={setPagina}
      aoSair={async () => { await sair(); aoSair(); }} titulo={titulo} nomeUsuario={loja?.nome}
      topo={<>
        {novos > 0 && <button onClick={() => setPagina('pedidos')}><Selo tom="amarelo">{novos} novo{novos > 1 ? 's' : ''}</Selo></button>}
        {loja && (
          <button onClick={alternarAceitando} className="hidden sm:block" title="Alternar recebimento de pedidos">
            <Selo tom={loja.aceitandoPedidos ? 'verde' : 'vermelho'}>{loja.aceitandoPedidos ? '● Aceitando pedidos' : '● Pausado'}</Selo>
          </button>
        )}
      </>}
    >
      <Carga carregando={lojaReq.carregando && !loja} erro={lojaReq.erro} vazio={false} onTentar={lojaReq.recarregar} tituloVazio="">
        {pagina === 'inicio' && <Inicio {...props} />}
        {pagina === 'pedidos' && <Pedidos {...props} />}
        {pagina === 'desempenho' && <Desempenho {...props} />}
        {pagina === 'financeiro' && <Financeiro {...props} />}
        {pagina === 'cardapio' && <Cardapio {...props} />}
        {pagina === 'categorias' && <Categorias {...props} />}
        {pagina === 'promocoes' && <Promocoes {...props} />}
        {pagina === 'avaliacoes' && <Avaliacoes {...props} />}
        {pagina === 'configuracoes' && <Configuracoes {...props} />}
      </Carga>
    </PainelShell>
  );
}
