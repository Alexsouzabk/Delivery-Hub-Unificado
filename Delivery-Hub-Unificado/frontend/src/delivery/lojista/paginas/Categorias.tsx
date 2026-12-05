import { LayoutGrid, Pencil, Plus, Trash2 } from 'lucide-react';
import { IconeComida } from '../../ui';
import { PropsPagina } from '../LojistaApp';
import { useState } from 'react';
import { useAsync } from '../../lib/useAsync';
import { atualizarCategoria, criarCategoria, excluirCategoria, listarCategorias } from '../../services/lojista';
import { useFormulario } from '../../lib/useFormulario';
import { v } from '../../lib/validators';
import { ICONES_COMIDA } from '../../lib/rotulos';
import { AlertaErro, AvisoSemApi, Botao, Campo, Carga, Cartao, Confirmacao, Modal } from '../../ui';
import { Categoria } from '../../types/dominio';
import { mensagemDeErro } from '../../lib/api';

const regras = { nome: [v.min(2, 'Informe o nome da categoria'), v.max(40)] };

export default function Categorias(_props: PropsPagina) {
  const req = useAsync(s => listarCategorias(s), [], [] as Categoria[]);
  const [edicao, setEdicao] = useState<Categoria | 'nova' | null>(null);
  const [excluindo, setExcluindo] = useState<Categoria | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [apagando, setApagando] = useState(false);
  const f = useFormulario({ nome: '', icone: 'prato' }, regras);

  const abrir = (c: Categoria | 'nova') => { setEdicao(c); f.resetar(c === 'nova' ? { nome: '', icone: 'prato' } : { nome: c.nome, icone: c.icone }); };

  const salvar = async () => {
    const ok = await f.enviar(async d => {
      const dados = { nome: d.nome.trim(), icone: d.icone };
      if (edicao === 'nova') { const nova = await criarCategoria(dados); req.setData([...req.data, nova]); }
      else if (edicao) { const at = await atualizarCategoria(edicao.id, dados); req.setData(req.data.map(c => (c.id === at.id ? at : c))); }
    });
    if (ok) setEdicao(null);
  };

  const apagar = async () => {
    if (!excluindo) return;
    setApagando(true); setErro(null);
    try { await excluirCategoria(excluindo.id); req.setData(req.data.filter(c => c.id !== excluindo.id)); setExcluindo(null); }
    catch (e) { setErro(mensagemDeErro(e)); setExcluindo(null); }
    finally { setApagando(false); }
  };

  return (
    <div className="space-y-5">
      {req.semApi && <AvisoSemApi />}
      <AlertaErro mensagem={erro} />
      <div className="flex justify-between items-center">
        <p className="text-gray-500 text-sm">{req.data.length} categoria(s) cadastrada(s)</p>
        <Botao onClick={() => abrir('nova')}><Plus className="ico" aria-hidden /> Nova categoria</Botao>
      </div>
      <Carga carregando={req.carregando} erro={req.erro} onTentar={req.recarregar} vazio={req.data.length === 0}
        iconeVazio={LayoutGrid} tituloVazio="Nenhuma categoria cadastrada" textoVazio="Crie categorias para organizar o seu cardápio."
        acaoVazio={<Botao onClick={() => abrir('nova')}>Criar primeira categoria</Botao>}>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {req.data.map(c => (
            <Cartao key={c.id} className="p-5 flex items-center gap-4 hover:shadow-md transition">
              <div className="w-14 h-14 rounded-[18px] bg-[#DCEEFF] text-[#102D50] flex items-center justify-center flex-shrink-0"><IconeComida chave={c.icone} nome={c.nome} size={26} /></div>
              <div className="flex-1 min-w-0">
                <h4 className="font-bold text-gray-800 truncate">{c.nome}</h4>
                <p className="text-sm text-gray-500">{c.totalProdutos} produto{c.totalProdutos !== 1 ? 's' : ''}</p>
                <div className="flex gap-2 mt-2">
                  <Botao pequeno variante="contorno" onClick={() => abrir(c)}><Pencil className="ico" aria-hidden /> Editar</Botao>
                  <Botao pequeno variante="perigo" onClick={() => setExcluindo(c)}><Trash2 className="ico" aria-hidden /> Excluir</Botao>
                </div>
              </div>
            </Cartao>
          ))}
        </div>
      </Carga>

      {edicao && (
        <Modal titulo={edicao === 'nova' ? 'Nova categoria' : 'Editar categoria'} onFechar={() => setEdicao(null)} largura="sm">
          <div className="space-y-4">
            <Campo rotulo="Nome *" value={f.valores.nome} onChange={x => f.definir('nome', x)} erro={f.erros.nome} placeholder="Ex.: Lanches" maxLength={40} />
            <div>
              <p className="text-sm font-medium text-gray-700 mb-2">Ícone</p>
              <div className="grid grid-cols-7 gap-1.5">
                {ICONES_COMIDA.map(e => (
                  <button key={e} type="button" onClick={() => f.definir('icone', e)} title={e} className={`h-10 rounded-xl flex items-center justify-center text-[#102D50] ${f.valores.icone === e ? 'bg-red-100 ring-2 ring-red-400' : 'bg-gray-50 hover:bg-gray-100'}`}><IconeComida chave={e} size={20} /></button>
                ))}
              </div>
            </div>
            <AlertaErro mensagem={f.erroGeral} />
            <div className="flex gap-3"><Botao variante="contorno" bloco onClick={() => setEdicao(null)}>Cancelar</Botao><Botao bloco carregando={f.enviando} onClick={salvar}>Salvar</Botao></div>
          </div>
        </Modal>
      )}
      {excluindo && (
        <Confirmacao titulo="Excluir categoria" rotuloConfirmar="Excluir" carregando={apagando} onCancelar={() => setExcluindo(null)} onConfirmar={apagar}
          mensagem={`Excluir "${excluindo.nome}"? ${excluindo.totalProdutos > 0 ? `Ela possui ${excluindo.totalProdutos} produto(s); mova-os para outra categoria antes.` : 'Esta ação não pode ser desfeita.'}`} />
      )}
    </div>
  );
}
