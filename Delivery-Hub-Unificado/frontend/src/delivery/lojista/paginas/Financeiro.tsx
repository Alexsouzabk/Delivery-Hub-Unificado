import { Landmark, Wallet } from 'lucide-react';
import { useState } from 'react';
import { useAsync } from '../../lib/useAsync';
import { exportarLancamentosUrl, obterFinanceiro } from '../../services/lojista';
import { baixarArquivo, mensagemDeErro } from '../../lib/api';
import { dataCurta, moeda, percentual } from '../../lib/format';
import { AlertaErro, AvisoSemApi, Botao, Campo, Carga, Cartao } from '../../ui';
import { ResumoFinanceiro } from '../../types/dominio';
import { PropsPagina } from '../LojistaApp';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const seteDiasAtras = () => { const d = new Date(); d.setDate(d.getDate() - 6); return iso(d); };

export default function Financeiro({ loja, navegar }: PropsPagina) {
  const [inicio, setInicio] = useState(seteDiasAtras());
  const [fim, setFim] = useState(iso(new Date()));
  const [erro, setErro] = useState<string | null>(null);
  const [baixando, setBaixando] = useState(false);
  const periodoOk = inicio !== '' && fim !== '' && inicio <= fim;
  const req = useAsync<ResumoFinanceiro | null>(s => (periodoOk ? obterFinanceiro({ inicio, fim }, s) : Promise.resolve(null)), [inicio, fim, periodoOk], null);
  const r = req.data;

  const baixar = async () => {
    setBaixando(true); setErro(null);
    try { await baixarArquivo(exportarLancamentosUrl({ inicio, fim }), `lancamentos_${inicio}_${fim}.csv`, 'lojista'); }
    catch (e) { setErro(mensagemDeErro(e)); }
    finally { setBaixando(false); }
  };

  const banco = loja?.dadosBancarios;
  return (
    <div className="space-y-6">
      {req.semApi && <AvisoSemApi />}
      <AlertaErro mensagem={erro} />
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div><h2 className="text-2xl font-bold text-gray-800">Financeiro</h2><p className="text-sm text-gray-500">Repasses, taxas e faturamento do período.</p></div>
        <div className="flex flex-wrap items-end gap-3">
          <Campo rotulo="De" type="date" value={inicio} max={fim} onChange={setInicio} />
          <Campo rotulo="Até" type="date" value={fim} min={inicio} max={iso(new Date())} onChange={setFim} erro={!periodoOk ? 'Período inválido' : undefined} />
          <Botao variante="contorno" carregando={baixando} disabled={!periodoOk} onClick={baixar}>Baixar lançamentos</Botao>
        </div>
      </div>

      <Carga carregando={req.carregando} erro={req.erro} onTentar={req.recarregar} vazio={!r} iconeVazio={Wallet} tituloVazio="Sem lançamentos para exibir" textoVazio="Escolha um período para consultar os valores.">
        {r && <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Cartao className="p-6"><p className="text-xs text-gray-400 font-bold uppercase mb-1">Total de vendas (bruto)</p><p className="text-2xl font-black text-gray-800">{moeda(r.totalBruto)}</p>
              <div className="mt-4 flex gap-4 text-xs"><span className="text-green-600 font-bold">{r.vendasConcluidas} concluídas</span><span className="text-red-500 font-bold">{r.vendasCanceladas} canceladas</span></div></Cartao>
            <Cartao className="p-6"><p className="text-xs text-gray-400 font-bold uppercase mb-1">Repasse de hoje</p><p className="text-2xl font-black text-gray-800">{moeda(r.repasseHoje)}</p>
              {banco?.conta && <p className="text-xs text-gray-500 mt-1">Conta {banco.agencia}/{banco.conta}-{banco.digito}</p>}</Cartao>
            <Cartao className="p-6"><p className="text-xs text-gray-400 font-bold uppercase mb-1">Repasses agendados</p><p className="text-2xl font-black text-gray-800">{moeda(r.repasseAgendado)}</p>
              <p className="text-xs text-gray-500 mt-1">{r.proximoRepasse ? `Próximo pagamento: ${dataCurta(r.proximoRepasse)}` : 'Sem pagamento agendado'}</p></Cartao>
          </div>

          <Cartao className="overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-50 bg-gray-50/50 flex justify-between items-center flex-wrap gap-2">
              <h3 className="font-bold text-gray-800">Detalhamento do repasse</h3>
              <span className="text-xs font-bold text-gray-400 uppercase">Período: {dataCurta(r.periodoInicio)} a {dataCurta(r.periodoFim)}</span>
            </div>
            <div className="p-6 flex flex-col md:flex-row gap-8">
              <div className="flex-1"><div className="p-5 bg-red-50 rounded-2xl border border-red-100">
                <p className="text-sm font-semibold text-red-800 mb-1">Valor a receber</p><p className="text-3xl font-black text-red-600">{moeda(r.valorLiquido)}</p>
                <p className="text-xs text-red-500 font-medium mt-1">{r.statusRepasse === 'pago' ? `Pago em ${dataCurta(r.pagoEm)}` : r.statusRepasse === 'agendado' ? 'Pagamento agendado' : r.statusRepasse === 'pendente' ? 'Pagamento pendente' : 'Sem repasse no período'}</p></div></div>
              <div className="flex-[1.5] space-y-3">
                {[
                  { l: 'Total de vendas no período', v: r.totalBruto, sub: `${r.vendasConcluidas} venda(s) concluída(s).` },
                  { l: 'Recebido diretamente na loja', v: -r.recebidoNaLoja, sub: `Referente a ${r.recebidoNaLojaQtd} venda(s) pagas na entrega.` },
                  { l: `Comissão da plataforma (${percentual(r.comissaoPercentual)})`, v: -r.comissaoValor, sub: 'Cobrada sobre o valor dos itens vendidos.' },
                  { l: `Taxa de transação (${percentual(r.taxaTransacaoPercentual)})`, v: -r.taxaTransacaoValor, sub: 'Cobrada nos pagamentos realizados pelo aplicativo.' },
                  { l: 'Outros lançamentos', v: r.outrosLancamentos, sub: 'Créditos e cobranças avulsas.' },
                ].map(i => (
                  <div key={i.l} className="flex justify-between items-start py-2 border-b border-gray-50 last:border-0 gap-4">
                    <div className="max-w-[70%]"><p className="text-sm font-semibold text-gray-700">{i.l}</p><p className="text-xs text-gray-400 mt-0.5">{i.sub}</p></div>
                    <span className={`text-sm font-black ${i.v < 0 ? 'text-red-500' : 'text-gray-800'}`}>{moeda(i.v)}</span>
                  </div>
                ))}
                <div className="flex justify-between items-center pt-4 border-t border-gray-200"><span className="font-black text-gray-800 uppercase">Total líquido</span><span className="text-xl font-black text-green-600">{moeda(r.valorLiquido)}</span></div>
              </div>
            </div>
          </Cartao>
        </>}
      </Carga>

      <Cartao className="p-6 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-4"><div className="w-12 h-12 bg-gray-100 rounded-xl flex items-center justify-center text-2xl"><Landmark className="ico" aria-hidden /></div>
          <div><h4 className="font-bold text-gray-800">Dados bancários</h4>
            {banco?.conta ? <p className="text-xs text-gray-500">{banco.banco} · Ag. {banco.agencia} · Conta {banco.conta}-{banco.digito}{banco.chavePix ? ` · PIX cadastrado` : ''}</p>
              : <p className="text-xs text-gray-500">Nenhuma conta cadastrada. Cadastre para receber seus repasses.</p>}</div></div>
        <Botao variante="suave" pequeno onClick={() => navegar('configuracoes')}>{banco?.conta ? 'Editar dados' : 'Cadastrar conta'}</Botao>
      </Cartao>
    </div>
  );
}
