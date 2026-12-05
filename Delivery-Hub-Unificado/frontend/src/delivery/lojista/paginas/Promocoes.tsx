import { Pencil, Plus, TicketPercent, Trash2 } from 'lucide-react';
import { PropsPagina } from '../LojistaApp';
import { useState } from 'react';
import { useAsync } from '../../lib/useAsync';
import { atualizarCupom, criarCupom, excluirCupom, listarCupons } from '../../services/lojista';
import { useFormulario } from '../../lib/useFormulario';
import { v } from '../../lib/validators';
import { dataCurta, moeda, parseMoeda } from '../../lib/format';
import { rotuloCupom } from '../../lib/rotulos';
import { mensagemDeErro } from '../../lib/api';
import { Cupom, TipoCupom } from '../../types/dominio';
import { AlertaErro, AvisoSemApi, Botao, Campo, Carga, Cartao, Confirmacao, Modal, Selo, Seletor } from '../../ui';

const hoje = () => new Date().toISOString().slice(0, 10);
const vazio = { codigo: '', tipo: 'percentual' as TipoCupom, valor: '', pedidoMinimo: '0', limiteUso: '100', validoDe: hoje(), validoAte: '' };

export default function Promocoes(_props: PropsPagina) {
  const req = useAsync(s => listarCupons(s), [], [] as Cupom[]);
  const [edicao, setEdicao] = useState<Cupom | 'novo' | null>(null);
  const [excluindo, setExcluindo] = useState<Cupom | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const regras = {
    codigo: [v.min(3, 'Mínimo de 3 caracteres'), (x: string) => (/^[A-Z0-9_-]+$/.test(x) ? null : 'Use apenas letras maiúsculas, números, - ou _')],
    valor: [(x: string) => (vazioFrete.current ? null : parseMoeda(x) > 0 ? null : 'Informe um valor maior que zero')],
    pedidoMinimo: [(x: string) => (x.trim() === '' || parseMoeda(x) >= 0 ? null : 'Valor inválido')],
    limiteUso: [v.numeroPositivo('Informe o limite de usos')],
    validoDe: [v.obrigatorio('Informe a data inicial')],
    validoAte: [v.obrigatorio('Informe a data final')],
  };
  const vazioFrete = { current: false };
  const f = useFormulario<typeof vazio>(vazio, regras as never);
  vazioFrete.current = f.valores.tipo === 'frete_gratis';

  const abrir = (c: Cupom | 'novo') => {
    setEdicao(c);
    f.resetar(c === 'novo' ? vazio : { codigo: c.codigo, tipo: c.tipo, valor: String(c.valor).replace('.', ','), pedidoMinimo: String(c.pedidoMinimo).replace('.', ','), limiteUso: String(c.limiteUso), validoDe: c.validoDe.slice(0, 10), validoAte: c.validoAte.slice(0, 10) });
  };

  const salvar = async () => {
    const ok = await f.enviar(async d => {
      if (d.validoAte < d.validoDe) throw new Error('A data final não pode ser anterior à data inicial.');
      const valor = d.tipo === 'frete_gratis' ? 0 : parseMoeda(d.valor);
      if (d.tipo === 'percentual' && valor > 100) throw new Error('O desconto percentual não pode passar de 100%.');
      const dados = { codigo: d.codigo, tipo: d.tipo, valor, pedidoMinimo: parseMoeda(d.pedidoMinimo || '0'), limiteUso: Number(d.limiteUso), validoDe: d.validoDe, validoAte: d.validoAte, ativo: true };
      if (edicao === 'novo') req.setData([...req.data, await criarCupom(dados)]);
      else if (edicao) { const { ativo: _a, ...resto } = dados; const at = await atualizarCupom(edicao.id, resto); req.setData(req.data.map(c => (c.id === at.id ? at : c))); }
    });
    if (ok) setEdicao(null);
  };

  const alternar = async (c: Cupom) => {
    setErro(null);
    try { const at = await atualizarCupom(c.id, { ativo: !c.ativo }); req.setData(req.data.map(x => (x.id === at.id ? at : x))); }
    catch (e) { setErro(mensagemDeErro(e)); }
  };
  const apagar = async () => {
    if (!excluindo) return;
    try { await excluirCupom(excluindo.id); req.setData(req.data.filter(c => c.id !== excluindo.id)); }
    catch (e) { setErro(mensagemDeErro(e)); }
    setExcluindo(null);
  };
  const descricao = (c: Cupom) => c.tipo === 'percentual' ? `${c.valor}% de desconto` : c.tipo === 'valor_fixo' ? `${moeda(c.valor)} de desconto` : 'Frete grátis';
  const vencido = (c: Cupom) => c.validoAte.slice(0, 10) < hoje();

  return (
    <div className="space-y-5">
      {req.semApi && <AvisoSemApi />}
      <AlertaErro mensagem={erro} />
      <div className="flex justify-between items-center"><p className="text-sm text-gray-500">{req.data.length} cupom(ns)</p><Botao onClick={() => abrir('novo')}><Plus className="ico" aria-hidden /> Novo cupom</Botao></div>
      <Carga carregando={req.carregando} erro={req.erro} onTentar={req.recarregar} vazio={req.data.length === 0} iconeVazio={TicketPercent} tituloVazio="Nenhum cupom criado" textoVazio="Crie cupons para atrair novos clientes.">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {req.data.map(c => (
            <Cartao key={c.id} className="p-5">
              <div className="flex justify-between items-start gap-3">
                <div><span className="font-mono font-bold text-red-600 bg-red-50 border border-dashed border-red-300 rounded-lg px-3 py-1">{c.codigo}</span><p className="font-semibold text-gray-800 mt-2">{descricao(c)}</p></div>
                {vencido(c) ? <Selo tom="cinza">Expirado</Selo> : c.ativo ? <Selo tom="verde">Ativo</Selo> : <Selo>Pausado</Selo>}
              </div>
              <div className="text-xs text-gray-500 mt-3 space-y-0.5">
                <p>{rotuloCupom[c.tipo]} · pedido mínimo {moeda(c.pedidoMinimo)}</p>
                <p>Válido de {dataCurta(c.validoDe)} a {dataCurta(c.validoAte)}</p>
                <p>{c.usos} de {c.limiteUso} usos</p>
              </div>
              <div className="h-1.5 bg-gray-100 rounded-full mt-2 overflow-hidden"><div className="h-full bg-red-400" style={{ width: `${Math.min(100, (c.usos / Math.max(1, c.limiteUso)) * 100)}%` }} /></div>
              <div className="flex gap-2 mt-4">
                <Botao pequeno bloco variante="contorno" onClick={() => alternar(c)}>{c.ativo ? 'Pausar' : 'Ativar'}</Botao>
                <Botao pequeno bloco variante="contorno" onClick={() => abrir(c)}><Pencil className="ico" aria-hidden /> Editar</Botao>
                <Botao pequeno variante="perigo" onClick={() => setExcluindo(c)}><Trash2 className="ico" aria-hidden /></Botao>
              </div>
            </Cartao>
          ))}
        </div>
      </Carga>

      {edicao && (
        <Modal titulo={edicao === 'novo' ? 'Novo cupom' : 'Editar cupom'} onFechar={() => setEdicao(null)}>
          <div className="space-y-4">
            <Campo rotulo="Código *" value={f.valores.codigo} onChange={x => f.definir('codigo', x)} mascara={x => x.toUpperCase().replace(/[^A-Z0-9_-]/g, '')} erro={f.erros.codigo} maxLength={20} placeholder="BEMVINDO10" />
            <Seletor rotulo="Tipo de desconto" value={f.valores.tipo} onChange={x => f.definir('tipo', x as TipoCupom)} opcoes={Object.entries(rotuloCupom).map(([valor, rotulo]) => ({ valor, rotulo }))} />
            {f.valores.tipo !== 'frete_gratis' && <Campo rotulo={f.valores.tipo === 'percentual' ? 'Desconto (%) *' : 'Desconto (R$) *'} inputMode="decimal" value={f.valores.valor} onChange={x => f.definir('valor', x)} erro={f.erros.valor} />}
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Pedido mínimo (R$)" inputMode="decimal" value={f.valores.pedidoMinimo} onChange={x => f.definir('pedidoMinimo', x)} erro={f.erros.pedidoMinimo} />
              <Campo rotulo="Limite de usos *" inputMode="numeric" value={f.valores.limiteUso} onChange={x => f.definir('limiteUso', x.replace(/\D/g, ''))} erro={f.erros.limiteUso} />
              <Campo rotulo="Válido de *" type="date" value={f.valores.validoDe} onChange={x => f.definir('validoDe', x)} erro={f.erros.validoDe} />
              <Campo rotulo="Válido até *" type="date" min={f.valores.validoDe} value={f.valores.validoAte} onChange={x => f.definir('validoAte', x)} erro={f.erros.validoAte} />
            </div>
            <AlertaErro mensagem={f.erroGeral} />
            <div className="flex gap-3"><Botao variante="contorno" bloco onClick={() => setEdicao(null)}>Cancelar</Botao><Botao bloco carregando={f.enviando} onClick={salvar}>Salvar cupom</Botao></div>
          </div>
        </Modal>
      )}
      {excluindo && <Confirmacao titulo="Excluir cupom" mensagem={`Excluir o cupom ${excluindo.codigo}?`} rotuloConfirmar="Excluir" onCancelar={() => setExcluindo(null)} onConfirmar={apagar} />}
    </div>
  );
}
