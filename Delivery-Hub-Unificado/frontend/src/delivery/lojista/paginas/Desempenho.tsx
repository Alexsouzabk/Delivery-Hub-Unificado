import { CircleX, Clock3, CreditCard, Timer, TrendingUp } from 'lucide-react';
import { PropsPagina } from '../LojistaApp';
import { useState } from 'react';
import { useAsync } from '../../lib/useAsync';
import { obterDesempenho } from '../../services/lojista';
import { moeda, numero, percentual } from '../../lib/format';
import { Desempenho as TDesempenho } from '../../types/dominio';
import { AvisoSemApi, Carga, Cartao, Chip, Indicador, Seletor } from '../../ui';

type Aba = 'vendas' | 'operacao' | 'cardapio';
type Periodo = '7d' | '30d' | 'mes';

function Barras({ itens, vazio }: { itens: { rotulo: string; valor: number }[]; vazio: string }) {
  const max = Math.max(1, ...itens.map(i => i.valor));
  if (itens.length === 0) return <p className="text-sm text-gray-400 py-6 text-center">{vazio}</p>;
  return (
    <div className="space-y-4">
      {itens.map(i => (
        <div key={i.rotulo} className="flex items-center gap-3">
          <span className="text-xs text-gray-500 w-28 truncate">{i.rotulo}</span>
          <div className="flex-1 h-3 bg-gray-50 rounded-full overflow-hidden"><div className="h-full bg-red-400 rounded-full" style={{ width: `${(i.valor / max) * 100}%` }} /></div>
          <span className="text-xs font-bold text-gray-700 w-10 text-right">{numero(i.valor)}</span>
        </div>
      ))}
    </div>
  );
}

export default function Desempenho(_props: PropsPagina) {
  const [aba, setAba] = useState<Aba>('vendas');
  const [periodo, setPeriodo] = useState<Periodo>('7d');
  const req = useAsync<TDesempenho | null>(s => obterDesempenho({ periodo }, s), [periodo], null);
  const d = req.data;
  const funil = d ? [
    { rotulo: 'Visitas à loja', valor: d.funil.visitas }, { rotulo: 'Visualizações de produto', valor: d.funil.visualizacoes },
    { rotulo: 'Adicionaram à sacola', valor: d.funil.sacola }, { rotulo: 'Revisaram o pedido', valor: d.funil.revisao }, { rotulo: 'Pedidos concluídos', valor: d.funil.concluidos },
  ] : [];

  return (
    <div className="space-y-6">
      {req.semApi && <AvisoSemApi />}
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div><h2 className="text-2xl font-bold text-gray-800">Desempenho</h2><p className="text-sm text-gray-500">Indicadores reais da sua loja no período.</p></div>
        <div className="w-48"><Seletor value={periodo} onChange={x => setPeriodo(x as Periodo)} opcoes={[{ valor: '7d', rotulo: 'Últimos 7 dias' }, { valor: '30d', rotulo: 'Últimos 30 dias' }, { valor: 'mes', rotulo: 'Mês atual' }]} /></div>
      </div>
      <div className="flex gap-2">
        {([['vendas', 'Vendas'], ['operacao', 'Operação'], ['cardapio', 'Cardápio']] as const).map(([id, r]) => <Chip key={id} ativo={aba === id} onClick={() => setAba(id)}>{r}</Chip>)}
      </div>

      <Carga carregando={req.carregando} erro={req.erro} onTentar={req.recarregar} vazio={!d} iconeVazio={TrendingUp} tituloVazio="Sem dados de desempenho" textoVazio="Os indicadores aparecem assim que houver pedidos no período.">
        {d && aba === 'vendas' && (
          <div className="space-y-6 fade-in">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Indicador rotulo="Vendas realizadas" valor={numero(d.totalVendas)} />
              <Indicador rotulo="Valor total das vendas" valor={moeda(d.valorTotal)} />
              <Indicador rotulo="Ticket médio" valor={moeda(d.ticketMedio)} />
              <Indicador rotulo="Novos clientes" valor={numero(d.novosClientes)} />
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Cartao className="p-6"><h3 className="font-bold text-gray-800 mb-4"><Clock3 className="ico" aria-hidden /> Horários com mais vendas</h3><Barras vazio="Sem vendas no período." itens={d.horarios.map(h => ({ rotulo: h.faixa, valor: h.vendas }))} /></Cartao>
              <Cartao className="p-6"><h3 className="font-bold text-gray-800 mb-4"><CreditCard className="ico" aria-hidden /> Formas de pagamento</h3><Barras vazio="Sem vendas no período." itens={d.pagamentos.map(p => ({ rotulo: p.metodo, valor: p.vendas }))} /></Cartao>
            </div>
          </div>
        )}
        {d && aba === 'operacao' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 fade-in">
            <Indicador icone={Timer} rotulo="Tempo médio de preparo" valor={d.tempoMedioPreparoMin != null ? `${Math.round(d.tempoMedioPreparoMin)} min` : '—'} />
            <Indicador icone={CircleX} rotulo="Taxa de cancelamento" valor={d.taxaCancelamento != null ? percentual(d.taxaCancelamento) : '—'} />
          </div>
        )}
        {d && aba === 'cardapio' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 fade-in">
            <Cartao className="p-6"><h3 className="font-bold text-gray-800 mb-4">Funil de vendas</h3><Barras vazio="Sem acessos no período." itens={funil} /></Cartao>
            <Cartao className="p-6"><h3 className="font-bold text-gray-800 mb-4">Itens mais vendidos</h3><Barras vazio="Sem vendas no período." itens={d.maisVendidos.map(m => ({ rotulo: m.nome, valor: m.quantidade }))} /></Cartao>
          </div>
        )}
      </Carga>
    </div>
  );
}
