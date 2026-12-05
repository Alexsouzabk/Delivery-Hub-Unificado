import { useAsync } from '../../lib/useAsync';
import { listarPedidos, listarProdutos } from '../../services/lojista';
import { moeda, horaCurta } from '../../lib/format';
import { rotuloStatusPedido, tomStatusPedido } from '../../lib/rotulos';
import { Avatar, AvisoSemApi, Botao, Cartao, Carga, Estrelas, Indicador } from '../../ui';
import { PropsPagina } from '../LojistaApp';

const mesmoDia = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();

export default function Inicio({ loja, navegar }: PropsPagina) {
  const ped = useAsync(s => listarPedidos({}, s), [], []);
  const prod = useAsync(s => listarProdutos(s), [], []);

  const hoje = ped.data.filter(p => mesmoDia(p.criadoEm));
  const receitaHoje = hoje.filter(p => p.status !== 'cancelado').reduce((s, p) => s + p.total, 0);
  const contar = (st: string) => hoje.filter(p => p.status === st).length;
  const recentes = [...ped.data].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)).slice(0, 5);
  const topo = [...prod.data].filter(p => p.disponivel).sort((a, b) => b.totalVendas - a.totalVendas).slice(0, 5);

  return (
    <div className="space-y-6">
      {ped.semApi && <AvisoSemApi />}
      <div className="rounded-2xl p-5 text-white flex items-center justify-between" style={{ background: 'linear-gradient(135deg,#174B7A,#102D50)' }}>
        <div>
          <h2 className="text-xl font-bold">Olá{loja ? `, ${loja.nome}` : ''}! 👋</h2>
          <p className="text-red-100 text-sm mt-1">Resumo de hoje</p>
          {loja && (
            <div className="flex items-center gap-3 mt-3 text-sm flex-wrap">
              <span className="bg-white/20 px-2 py-0.5 rounded-full"><Estrelas nota={loja.nota} /></span>
              <span>{loja.totalAvaliacoes} avaliações</span>
              <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${loja.aberta ? 'bg-green-400/30' : 'bg-black/20'}`}>{loja.aberta ? 'Aberto' : 'Fechado'}</span>
            </div>
          )}
        </div>
        <div className="text-6xl hidden sm:block">{loja?.icone ?? '🍽️'}</div>
      </div>

      <Carga carregando={ped.carregando} erro={ped.erro} vazio={false} onTentar={ped.recarregar} tituloVazio="">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Indicador icone="💰" rotulo="Receita hoje" valor={moeda(receitaHoje)} />
          <Indicador icone="⏳" rotulo="Pedidos pendentes" valor={contar('pendente')} />
          <Indicador icone="🍳" rotulo="Em preparo" valor={contar('preparando')} />
          <Indicador icone="✅" rotulo="Entregues hoje" valor={contar('entregue')} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
          <Cartao className="overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex justify-between items-center">
              <h3 className="font-bold text-gray-800">Pedidos recentes</h3>
              <button onClick={() => navegar('pedidos')} className="text-red-500 text-sm font-semibold hover:underline">Ver todos</button>
            </div>
            {recentes.length === 0 ? <p className="text-sm text-gray-400 text-center py-10">Nenhum pedido ainda.</p> : (
              <div className="divide-y divide-gray-50">
                {recentes.map(o => (
                  <div key={o.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar nome={o.clienteNome} tamanho={36} />
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-gray-800 truncate">{o.clienteNome}</p>
                        <p className="text-xs text-gray-400">#{o.codigo} · {horaCurta(o.criadoEm)} · {o.itens.length} item(ns)</p>
                      </div>
                    </div>
                    <div className="text-right flex flex-col items-end gap-1">
                      <span className="text-xs font-semibold text-gray-600">{rotuloStatusPedido[o.status]}</span>
                      <span className={`w-2 h-2 rounded-full ${tomStatusPedido[o.status] === 'verde' ? 'bg-green-500' : tomStatusPedido[o.status] === 'vermelho' ? 'bg-red-500' : 'bg-orange-400'}`} />
                      <span className="text-sm font-bold text-gray-700">{moeda(o.total)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Cartao>

          <Cartao className="overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex justify-between items-center">
              <h3 className="font-bold text-gray-800">Mais vendidos</h3>
              <button onClick={() => navegar('cardapio')} className="text-red-500 text-sm font-semibold hover:underline">Ver cardápio</button>
            </div>
            {topo.length === 0 ? <p className="text-sm text-gray-400 text-center py-10">Cadastre produtos para ver o ranking.</p> : (
              <div className="divide-y divide-gray-50">
                {topo.map((p, i) => (
                  <div key={p.id} className="px-5 py-3 flex items-center gap-3">
                    <span className="text-gray-400 text-sm font-bold w-5">#{i + 1}</span>
                    <div className="w-9 h-9 rounded-xl bg-gray-100 flex items-center justify-center text-xl">{p.icone}</div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm text-gray-800 truncate">{p.nome}</p>
                      <p className="text-xs text-gray-400">{p.totalVendas} vendidos</p>
                    </div>
                    <p className="font-bold text-red-500 text-sm">{moeda(p.preco)}</p>
                  </div>
                ))}
              </div>
            )}
          </Cartao>
        </div>
      </Carga>

      <Cartao className="p-5">
        <h3 className="font-bold text-gray-800 mb-4">Ações rápidas</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {([['Adicionar produto', '➕', 'cardapio'], ['Ver pedidos', '📋', 'pedidos'], ['Criar cupom', '🏷️', 'promocoes'], ['Ver avaliações', '⭐', 'avaliacoes']] as const).map(([r, i, p]) => (
            <Botao key={r} variante="contorno" onClick={() => navegar(p)} className="flex-col !py-4"><span className="text-2xl">{i}</span><span className="text-xs">{r}</span></Botao>
          ))}
        </div>
      </Cartao>
    </div>
  );
}
