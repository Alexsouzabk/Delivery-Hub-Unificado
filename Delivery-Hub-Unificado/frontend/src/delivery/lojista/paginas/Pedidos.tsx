import { Bike, ClipboardList, MapPin, NotebookPen } from 'lucide-react';
import { PropsPagina } from '../LojistaApp';
import { useMemo, useState } from 'react';
import { useAsync } from '../../lib/useAsync';
import { alterarStatusPedido, listarPedidos } from '../../services/lojista';
import { mensagemDeErro } from '../../lib/api';
import { dataHora, horaCurta, mascaraTelefone, moeda } from '../../lib/format';
import { proximoStatus, rotuloAvancar, rotuloPagamento, rotuloStatusPedido, tomStatusPedido } from '../../lib/rotulos';
import { Pedido, StatusPedido } from '../../types/dominio';
import { AlertaErro, Avatar, AvisoSemApi, Botao, Campo, Carga, Cartao, Chip, Confirmacao, Modal, Selo } from '../../ui';

const filtros: ('todos' | StatusPedido)[] = ['todos', 'pendente', 'confirmado', 'preparando', 'pronto', 'saiu_entrega', 'entregue', 'cancelado'];

export default function Pedidos(_props: PropsPagina) {
  const [filtro, setFiltro] = useState<(typeof filtros)[number]>('todos');
  const [busca, setBusca] = useState('');
  const [selecionado, setSelecionado] = useState<Pedido | null>(null);
  const [cancelando, setCancelando] = useState<Pedido | null>(null);
  const [processando, setProcessando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const req = useAsync(s => listarPedidos({}, s), [], [] as Pedido[]);

  const lista = useMemo(() => req.data.filter(o => {
    const termo = busca.trim().toLowerCase();
    return (filtro === 'todos' || o.status === filtro) &&
      (!termo || o.clienteNome.toLowerCase().includes(termo) || o.codigo.toLowerCase().includes(termo));
  }), [req.data, filtro, busca]);

  const contagem = useMemo(() => {
    const c: Record<string, number> = { todos: req.data.length };
    req.data.forEach(o => { c[o.status] = (c[o.status] ?? 0) + 1; });
    return c;
  }, [req.data]);

  const mudarStatus = async (o: Pedido, status: StatusPedido, motivo?: string) => {
    setProcessando(o.id); setErro(null);
    try {
      const atualizado = await alterarStatusPedido(o.id, status, motivo);
      req.setData(req.data.map(x => (x.id === o.id ? atualizado : x)));
      setSelecionado(s => (s?.id === o.id ? atualizado : s));
    } catch (e) { setErro(mensagemDeErro(e)); }
    finally { setProcessando(null); }
  };

  return (
    <div className="space-y-5">
      {req.semApi && <AvisoSemApi />}
      <AlertaErro mensagem={erro} />
      <Campo placeholder="Buscar por cliente ou código…" value={busca} onChange={setBusca} />
      <div className="flex gap-2 overflow-x-auto pb-1">
        {filtros.map(f => (
          <Chip key={f} ativo={filtro === f} onClick={() => setFiltro(f)}>
            {f === 'todos' ? 'Todos' : rotuloStatusPedido[f]}{contagem[f] ? ` (${contagem[f]})` : ''}
          </Chip>
        ))}
      </div>

      <Carga carregando={req.carregando} erro={req.erro} onTentar={req.recarregar} vazio={lista.length === 0}
        iconeVazio={ClipboardList} tituloVazio="Nenhum pedido encontrado" textoVazio={req.data.length ? 'Ajuste os filtros da busca.' : 'Os pedidos recebidos aparecerão aqui.'}>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {lista.map(o => {
            const prox = proximoStatus[o.status];
            return (
              <Cartao key={o.id} className="overflow-hidden hover:shadow-md transition cursor-pointer">
                <div onClick={() => setSelecionado(o)}>
                  <div className="px-4 py-3 border-b border-gray-50 flex items-center justify-between">
                    <div><p className="font-bold text-sm text-gray-800">#{o.codigo}</p><p className="text-xs text-gray-400">{horaCurta(o.criadoEm)}</p></div>
                    <Selo tom={tomStatusPedido[o.status]}>{rotuloStatusPedido[o.status]}</Selo>
                  </div>
                  <div className="px-4 py-3">
                    <div className="flex items-center gap-2 mb-2">
                      <Avatar nome={o.clienteNome} tamanho={32} />
                      <div><p className="font-semibold text-sm text-gray-800">{o.clienteNome}</p><p className="text-xs text-gray-400">{mascaraTelefone(o.clienteTelefone)}</p></div>
                    </div>
                    <div className="text-xs text-gray-500 mb-3 space-y-0.5">{o.itens.map((it, i) => <p key={i}>{it.quantidade}x {it.nome}</p>)}</div>
                    <div className="flex items-center justify-between">
                      <div><span className="font-bold text-gray-800">{moeda(o.total)}</span><span className="text-xs text-gray-400 ml-1">· {rotuloPagamento[o.metodoPagamento]}</span></div>
                    </div>
                  </div>
                </div>
                <div className="px-4 pb-3 flex gap-2">
                  {prox && <Botao pequeno bloco carregando={processando === o.id} onClick={() => mudarStatus(o, prox)}>{rotuloAvancar[o.status]}</Botao>}
                  {o.status === 'pendente' && <Botao pequeno variante="perigo" onClick={() => setCancelando(o)}>Cancelar</Botao>}
                </div>
              </Cartao>
            );
          })}
        </div>
      </Carga>

      {selecionado && (
        <Modal titulo={`Pedido #${selecionado.codigo}`} onFechar={() => setSelecionado(null)}>
          <div className="space-y-4">
            <div className="flex justify-between items-start gap-3">
              <div>
                <p className="font-bold text-gray-800 text-lg">{selecionado.clienteNome}</p>
                <p className="text-sm text-gray-500">{mascaraTelefone(selecionado.clienteTelefone)}</p>
                <p className="text-sm text-gray-500"><MapPin className="ico" aria-hidden /> {selecionado.enderecoEntrega}</p>
                <p className="text-xs text-gray-400 mt-1">{dataHora(selecionado.criadoEm)}</p>
              </div>
              <Selo tom={tomStatusPedido[selecionado.status]}>{rotuloStatusPedido[selecionado.status]}</Selo>
            </div>
            <div className="border border-gray-100 rounded-xl overflow-hidden text-sm">
              <div className="bg-gray-50 px-4 py-2 text-xs font-semibold text-gray-500 uppercase">Itens do pedido</div>
              {selecionado.itens.map((it, i) => (
                <div key={i} className="px-4 py-3 flex justify-between border-t border-gray-50"><span>{it.quantidade}x {it.nome}</span><span className="font-semibold">{moeda(it.precoUnitario * it.quantidade)}</span></div>
              ))}
              <div className="px-4 py-2 border-t border-gray-100 flex justify-between text-gray-500"><span>Taxa de entrega</span><span>{moeda(selecionado.taxaEntrega)}</span></div>
              {selecionado.desconto > 0 && <div className="px-4 py-2 flex justify-between text-green-600"><span>Desconto</span><span>-{moeda(selecionado.desconto)}</span></div>}
              <div className="px-4 py-3 border-t border-gray-200 flex justify-between font-bold"><span>Total</span><span className="text-red-500">{moeda(selecionado.total)}</span></div>
            </div>
            {selecionado.observacoes && <div className="bg-yellow-50 border border-yellow-200 rounded-xl px-4 py-3"><p className="text-xs font-semibold text-yellow-700 mb-1"><NotebookPen className="ico" aria-hidden /> Observações</p><p className="text-sm text-yellow-800">{selecionado.observacoes}</p></div>}
            <div className="flex gap-2 flex-wrap text-sm">
              <Selo>{rotuloPagamento[selecionado.metodoPagamento]}</Selo>
              <Selo tom={selecionado.statusPagamento === 'pago' ? 'verde' : selecionado.statusPagamento === 'falhou' ? 'vermelho' : 'amarelo'}>
                {selecionado.statusPagamento === 'pago' ? 'Pago' : selecionado.statusPagamento === 'falhou' ? 'Pagamento recusado' : 'Pagamento pendente'}
              </Selo>
              {selecionado.entregador && <Selo tom="azul"><Bike className="ico" aria-hidden /> {selecionado.entregador.nome}</Selo>}
            </div>
            <div className="flex gap-3">
              {proximoStatus[selecionado.status] && <Botao bloco carregando={processando === selecionado.id} onClick={() => mudarStatus(selecionado, proximoStatus[selecionado.status]!)}>{rotuloAvancar[selecionado.status]}</Botao>}
              {selecionado.status === 'pendente' && <Botao bloco variante="perigo" onClick={() => setCancelando(selecionado)}>Cancelar</Botao>}
            </div>
          </div>
        </Modal>
      )}

      {cancelando && (
        <Confirmacao titulo="Cancelar pedido" mensagem={`Deseja cancelar o pedido #${cancelando.codigo}? O cliente será avisado e o pagamento, estornado quando houver.`}
          rotuloConfirmar="Cancelar pedido" carregando={processando === cancelando.id}
          onCancelar={() => setCancelando(null)}
          onConfirmar={async () => { await mudarStatus(cancelando, 'cancelado', 'Cancelado pelo restaurante'); setCancelando(null); setSelecionado(null); }} />
      )}
    </div>
  );
}
