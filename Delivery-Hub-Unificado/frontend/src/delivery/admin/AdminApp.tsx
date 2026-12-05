import { BellRing, Bike, ChartColumn, HandCoins, Landmark, Plus, ShieldCheck, Store, TrendingUp, Wallet } from 'lucide-react';
import { useState } from 'react';
import PainelShell, { ItemMenu } from '../painel/PainelShell';
import LoginPainel from '../painel/LoginPainel';
import { useSessao } from '../lib/useSessao';
import { useAsync } from '../lib/useAsync';
import { useFormulario } from '../lib/useFormulario';
import { v } from '../lib/validators';
import { dataCurta, mascaraCNPJ, mascaraTelefone, moeda, numero, parseMoeda, percentual, somenteDigitos } from '../lib/format';
import { mensagemDeErro } from '../lib/api';
import * as adm from '../services/admin';
import { ConfigComissoes, LojaAdmin, MetricasAdmin, ResumoRepasses } from '../types/admin';
import { AlertaErro, AlertaSucesso, AvisoSemApi, Botao, Campo, Carga, Cartao, Confirmacao, Indicador, Modal, Selo } from '../ui';

type Aba = 'visao' | 'parceiros' | 'comissoes' | 'repasses';
const menu: ItemMenu<Aba>[] = [
  { id: 'visao', rotulo: 'Visão geral', icone: ChartColumn }, { id: 'parceiros', rotulo: 'Parceiros (lojas)', icone: Store },
  { id: 'comissoes', rotulo: 'Comissões', icone: HandCoins }, { id: 'repasses', rotulo: 'Repasses', icone: Landmark },
];

export default function AdminApp({ aoSair }: { aoSair: () => void }) {
  const { logado, aoEntrar, sair } = useSessao('admin');
  const [aba, setAba] = useState<Aba>('visao');
  if (!logado) return <LoginPainel perfil="admin" titulo="Admin Master" subtitulo="Gestão global da rede" icone={ShieldCheck} aoEntrar={aoEntrar} aoVoltar={aoSair} />;
  return (
    <PainelShell marca="Admin Master" subtitulo="Plataforma" icone={ShieldCheck} itens={menu} ativo={aba} aoNavegar={setAba} aoSair={async () => { await sair(); aoSair(); }} titulo={menu.find(m => m.id === aba)!.rotulo} nomeUsuario="Admin">
      {aba === 'visao' && <Visao />}{aba === 'parceiros' && <Parceiros />}{aba === 'comissoes' && <Comissoes />}{aba === 'repasses' && <Repasses />}
    </PainelShell>
  );
}

function Visao() {
  const req = useAsync<MetricasAdmin | null>(s => adm.metricas(s), [], null);
  const m = req.data;
  const maxPed = Math.max(1, ...(m?.pedidosPorDia.map(p => p.pedidos) ?? [1]));
  const maxRep = Math.max(1, ...(m?.topLojas.map(l => l.repasse) ?? [1]));
  return (
    <div className="space-y-6">
      {req.semApi && <AvisoSemApi />}
      <Carga carregando={req.carregando} erro={req.erro} onTentar={req.recarregar} vazio={!m} iconeVazio={ChartColumn} tituloVazio="Sem métricas ainda" textoVazio="Os números aparecem assim que a plataforma registrar pedidos.">
        {m && <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <Indicador icone={Wallet} rotulo="Faturamento total (GMV)" valor={moeda(m.gmv)} />
            <Indicador icone={TrendingUp} rotulo="Comissão líquida acumulada" valor={moeda(m.comissaoLiquida)} />
            <Indicador icone={Store} rotulo="Lojas parceiras ativas" valor={numero(m.lojasAtivas)} />
            <Indicador icone={Bike} rotulo="Entregadores online" valor={numero(m.entregadoresOnline)} />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Cartao className="p-6"><h3 className="font-bold text-gray-800 mb-6">Pedidos por dia (últimos 30 dias)</h3>
              {m.pedidosPorDia.length === 0 ? <p className="text-sm text-gray-400 text-center py-10">Sem pedidos no período.</p> : (
                <div className="h-56 flex items-end gap-1">{m.pedidosPorDia.map(p => (
                  <div key={p.dia} title={`${dataCurta(p.dia)}: ${p.pedidos}`} className="flex-1 bg-red-400 hover:bg-red-500 rounded-t-sm transition" style={{ height: `${(p.pedidos / maxPed) * 100}%` }} />))}</div>)}
            </Cartao>
            <Cartao className="p-6"><h3 className="font-bold text-gray-800 mb-6">Top restaurantes por repasse</h3>
              {m.topLojas.length === 0 ? <p className="text-sm text-gray-400 text-center py-10">Sem repasses no período.</p> : (
                <div className="space-y-4">{m.topLojas.map(l => (
                  <div key={l.lojaId} className="space-y-1.5"><div className="flex justify-between text-sm"><span className="font-semibold text-gray-700">{l.nome}</span><span className="text-gray-500">{moeda(l.repasse)}</span></div>
                    <div className="h-2 bg-gray-100 rounded-full overflow-hidden"><div className="h-full bg-red-400 rounded-full" style={{ width: `${(l.repasse / maxRep) * 100}%` }} /></div></div>))}</div>)}
            </Cartao>
          </div>
        </>}
      </Carga>
    </div>
  );
}

const regrasLoja = { nome: [v.min(2, 'Informe o nome')], cnpj: [v.cnpj()], email: [v.email()], telefone: [v.telefone()], cidade: [v.obrigatorio('Informe a cidade')], comissao: [(x: string) => { const n = parseMoeda(x); return n >= 0 && n <= 100 ? null : 'Informe de 0 a 100'; }] };

function Parceiros() {
  const req = useAsync(s => adm.listarLojas(s), [], [] as LojaAdmin[]);
  const [novo, setNovo] = useState(false);
  const [alvo, setAlvo] = useState<LojaAdmin | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [trabalhando, setTrabalhando] = useState(false);
  const f = useFormulario({ nome: '', cnpj: '', email: '', telefone: '', cidade: '', comissao: '12' }, regrasLoja);

  const criar = async () => {
    const ok = await f.enviar(async d => {
      const l = await adm.criarLoja({ nome: d.nome.trim(), cnpj: somenteDigitos(d.cnpj), email: d.email.trim(), telefone: somenteDigitos(d.telefone), cidade: d.cidade.trim(), comissaoPercentual: parseMoeda(d.comissao) });
      req.setData([...req.data, l]);
    });
    if (ok) { setNovo(false); f.resetar(); }
  };
  const alternar = async () => {
    if (!alvo) return; setTrabalhando(true); setErro(null);
    try { const at = await adm.alterarStatusLoja(alvo.id, alvo.status === 'suspenso' ? 'ativo' : 'suspenso'); req.setData(req.data.map(l => (l.id === at.id ? at : l))); }
    catch (e) { setErro(mensagemDeErro(e)); } finally { setTrabalhando(false); setAlvo(null); }
  };
  const E = f.erros as Record<string, string | undefined>;
  const tom = (s: LojaAdmin['status']) => (s === 'ativo' ? 'verde' : s === 'suspenso' ? 'vermelho' : 'amarelo');

  return (
    <div className="space-y-5">
      {req.semApi && <AvisoSemApi />}<AlertaErro mensagem={erro} />
      <div className="flex justify-between items-center"><p className="text-sm text-gray-500">{req.data.length} loja(s)</p><Botao onClick={() => { f.resetar(); setNovo(true); }}><Plus className="ico" aria-hidden /> Adicionar loja</Botao></div>
      <Carga carregando={req.carregando} erro={req.erro} onTentar={req.recarregar} vazio={req.data.length === 0} iconeVazio={Store} tituloVazio="Nenhuma loja cadastrada" textoVazio="Cadastre o primeiro restaurante parceiro.">
        <Cartao className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase"><tr>{['Restaurante', 'Cidade', 'Status', 'Vendas (mês)', 'Comissão', 'Ações'].map(h => <th key={h} className="px-5 py-3 font-semibold">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-gray-50">{req.data.map(l => (
            <tr key={l.id} className="hover:bg-gray-50"><td className="px-5 py-3 font-semibold text-gray-800">{l.nome}<p className="text-xs text-gray-400 font-normal">{mascaraCNPJ(l.cnpj)}</p></td><td className="px-5 py-3 text-gray-600">{l.cidade}</td>
              <td className="px-5 py-3"><Selo tom={tom(l.status)}>{l.status === 'ativo' ? 'Ativo' : l.status === 'suspenso' ? 'Suspenso' : 'Pendente'}</Selo></td>
              <td className="px-5 py-3">{moeda(l.vendasMes)}</td><td className="px-5 py-3">{percentual(l.comissaoPercentual)}</td>
              <td className="px-5 py-3"><Botao pequeno variante={l.status === 'suspenso' ? 'contorno' : 'perigo'} onClick={() => setAlvo(l)}>{l.status === 'suspenso' ? 'Reativar' : 'Suspender'}</Botao></td></tr>))}</tbody></table></Cartao>
      </Carga>
      {novo && (
        <Modal titulo="Adicionar nova loja" onFechar={() => setNovo(false)}><div className="space-y-4">
          <Campo rotulo="Nome do restaurante *" value={f.valores.nome} onChange={x => f.definir('nome', x)} erro={E.nome} />
          <Campo rotulo="CNPJ *" inputMode="numeric" value={f.valores.cnpj} onChange={x => f.definir('cnpj', x)} mascara={mascaraCNPJ} erro={E.cnpj} placeholder="00.000.000/0000-00" />
          <Campo rotulo="E-mail do responsável *" type="email" value={f.valores.email} onChange={x => f.definir('email', x)} erro={E.email} />
          <Campo rotulo="Telefone *" type="tel" value={f.valores.telefone} onChange={x => f.definir('telefone', x)} mascara={mascaraTelefone} erro={E.telefone} />
          <div className="grid grid-cols-2 gap-3"><Campo rotulo="Cidade *" value={f.valores.cidade} onChange={x => f.definir('cidade', x)} erro={E.cidade} /><Campo rotulo="Comissão (%) *" inputMode="decimal" value={f.valores.comissao} onChange={x => f.definir('comissao', x)} erro={E.comissao} /></div>
          <AlertaErro mensagem={f.erroGeral} />
          <div className="flex gap-3"><Botao variante="contorno" bloco onClick={() => setNovo(false)}>Cancelar</Botao><Botao bloco carregando={f.enviando} onClick={criar}>Cadastrar loja</Botao></div></div></Modal>
      )}
      {alvo && <Confirmacao titulo={alvo.status === 'suspenso' ? 'Reativar loja' : 'Suspender loja'} mensagem={alvo.status === 'suspenso' ? `Reativar ${alvo.nome}? A loja voltará a receber pedidos.` : `Suspender ${alvo.nome}? A loja deixará de aparecer para os clientes.`} rotuloConfirmar={alvo.status === 'suspenso' ? 'Reativar' : 'Suspender'} carregando={trabalhando} onCancelar={() => setAlvo(null)} onConfirmar={alternar} />}
    </div>
  );
}

function Comissoes() {
  const req = useAsync<ConfigComissoes | null>(s => adm.obterComissoes(s), [], null);
  const [ok, setOk] = useState<string | null>(null);
  const pct = (x: string) => { const n = parseMoeda(x); return n >= 0 && n <= 100 ? null : 'Informe de 0 a 100'; };
  const valorKm = (x: string) => (parseMoeda(x) >= 0 ? null : 'Valor inválido');
  const f = useFormulario({ padrao: '', cartao: '', seco: '', chuva: '' }, { padrao: [pct], cartao: [pct], seco: [valorKm], chuva: [valorKm] });
  const [carregado, setCarregado] = useState(false);
  if (req.data && !carregado) { setCarregado(true); f.resetar({ padrao: String(req.data.comissaoPadrao).replace('.', ','), cartao: String(req.data.taxaTransacaoCartao).replace('.', ','), seco: String(req.data.remuneracaoEntregadorKm.seco).replace('.', ','), chuva: String(req.data.remuneracaoEntregadorKm.chuva).replace('.', ',') }); }
  const salvar = async () => {
    setOk(null);
    const s = await f.enviar(async d => { const n = await adm.salvarComissoes({ comissaoPadrao: parseMoeda(d.padrao), taxaTransacaoCartao: parseMoeda(d.cartao), remuneracaoEntregadorKm: { seco: parseMoeda(d.seco), chuva: parseMoeda(d.chuva) } }); req.setData(n); });
    if (s) setOk('Taxas atualizadas. Valem para novos pedidos.');
  };
  const E = f.erros as Record<string, string | undefined>;
  return (
    <div className="space-y-6 max-w-2xl">
      {req.semApi && <AvisoSemApi />}
      <Carga carregando={req.carregando} erro={req.erro} onTentar={req.recarregar} vazio={false} tituloVazio="">
        <Cartao className="p-6 space-y-4"><h3 className="font-bold text-gray-800">Taxas globais</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Campo rotulo="Comissão padrão (%)" inputMode="decimal" value={f.valores.padrao} onChange={x => f.definir('padrao', x)} erro={E.padrao} />
            <Campo rotulo="Taxa de transação no cartão (%)" inputMode="decimal" value={f.valores.cartao} onChange={x => f.definir('cartao', x)} erro={E.cartao} />
            <Campo rotulo="Entregador — R$/km no seco" inputMode="decimal" value={f.valores.seco} onChange={x => f.definir('seco', x)} erro={E.seco} />
            <Campo rotulo="Entregador — R$/km na chuva" inputMode="decimal" value={f.valores.chuva} onChange={x => f.definir('chuva', x)} erro={E.chuva} />
          </div>
          <AlertaErro mensagem={f.erroGeral} /><AlertaSucesso mensagem={ok} />
          <div className="flex justify-end"><Botao carregando={f.enviando} onClick={salvar}>Salvar taxas</Botao></div></Cartao>
      </Carga>
    </div>
  );
}

function Repasses() {
  const req = useAsync<ResumoRepasses | null>(s => adm.repasses(s), [], null);
  const r = req.data;
  return (
    <div className="space-y-6">
      {req.semApi && <AvisoSemApi />}
      <Carga carregando={req.carregando} erro={req.erro} onTentar={req.recarregar} vazio={!r} iconeVazio={Landmark} tituloVazio="Sem repasses" textoVazio="Os repasses aparecem após as primeiras vendas concluídas.">
        {r && <>
          <div className="bg-red-50 border border-red-100 p-5 rounded-2xl text-sm text-red-700 font-semibold"><BellRing className="ico" aria-hidden /> {r.proximaRodada ? `Próxima rodada de pagamentos: ${dataCurta(r.proximaRodada)}` : 'Nenhuma rodada de pagamentos agendada.'}</div>
          <Cartao className="overflow-hidden"><div className="p-5 border-b border-gray-100 font-bold text-gray-800">Repasses pendentes (total: {moeda(r.totalPendente)})</div>
            {r.itens.length === 0 ? <p className="text-gray-400 text-center py-10 text-sm">Nenhum repasse pendente.</p> : (
              <div className="divide-y divide-gray-50">{r.itens.map(i => (
                <div key={i.id} className="px-5 py-3 flex justify-between items-center text-sm"><div><p className="font-semibold text-gray-800">{i.lojaNome}</p><p className="text-xs text-gray-400">Previsto para {dataCurta(i.previstoPara)}</p></div>
                  <div className="flex items-center gap-3"><Selo tom={i.status === 'pago' ? 'verde' : i.status === 'agendado' ? 'azul' : 'amarelo'}>{i.status === 'pago' ? 'Pago' : i.status === 'agendado' ? 'Agendado' : 'Pendente'}</Selo><span className="font-bold">{moeda(i.valor)}</span></div></div>))}</div>)}
          </Cartao>
        </>}
      </Carga>
    </div>
  );
}
