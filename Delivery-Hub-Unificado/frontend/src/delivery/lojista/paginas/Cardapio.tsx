import { CircleCheck, Pencil, Plus, ShoppingBag, Star, Timer, Trash2, UtensilsCrossed } from 'lucide-react';
import { IconeComida } from '../../ui';
import { useMemo, useState } from 'react';
import { useAsync } from '../../lib/useAsync';
import { atualizarProduto, criarProduto, excluirProduto, listarCategorias, listarProdutos } from '../../services/lojista';
import { useFormulario } from '../../lib/useFormulario';
import { v } from '../../lib/validators';
import { moeda, parseMoeda } from '../../lib/format';
import { ICONES_COMIDA } from '../../lib/rotulos';
import { mensagemDeErro } from '../../lib/api';
import { Categoria, Produto } from '../../types/dominio';
import { AlertaErro, AreaTexto, AvisoSemApi, Botao, Campo, Carga, Cartao, Confirmacao, Estrelas, Indicador, Modal, Selo, Seletor } from '../../ui';
import { PropsPagina } from '../LojistaApp';

const vazio = { nome: '', descricao: '', preco: '', precoOriginal: '', categoriaId: '', icone: 'prato', estoque: '0', tempoPreparoMin: '20', disponivel: true, destaque: false };

const regras = {
  nome: [v.min(2, 'Informe o nome do produto'), v.max(80)],
  descricao: [v.max(300, 'Máximo de 300 caracteres')],
  preco: [v.obrigatorio('Informe o preço'), (x: string) => (parseMoeda(x) > 0 ? null : 'O preço deve ser maior que zero')],
  precoOriginal: [(x: string) => (x.trim() === '' || parseMoeda(x) > 0 ? null : 'Preço original inválido')],
  categoriaId: [v.obrigatorio('Escolha uma categoria')],
  estoque: [v.inteiroNaoNegativo()],
  tempoPreparoMin: [v.numeroPositivo('Informe o tempo de preparo em minutos')],
};

export default function Cardapio({ navegar }: PropsPagina) {
  const prod = useAsync(s => listarProdutos(s), [], [] as Produto[]);
  const cats = useAsync(s => listarCategorias(s), [], [] as Categoria[]);
  const [busca, setBusca] = useState('');
  const [catFiltro, setCatFiltro] = useState('');
  const [edicao, setEdicao] = useState<Produto | 'novo' | null>(null);
  const [excluindo, setExcluindo] = useState<Produto | null>(null);
  const [apagando, setApagando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const f = useFormulario<typeof vazio>(vazio, regras as never);

  const lista = useMemo(() => prod.data.filter(p =>
    (!busca.trim() || p.nome.toLowerCase().includes(busca.trim().toLowerCase())) && (!catFiltro || p.categoriaId === catFiltro)), [prod.data, busca, catFiltro]);

  const abrir = (p: Produto | 'novo') => {
    setEdicao(p);
    f.resetar(p === 'novo' ? vazio : {
      nome: p.nome, descricao: p.descricao, preco: String(p.preco).replace('.', ','), precoOriginal: p.precoOriginal ? String(p.precoOriginal).replace('.', ',') : '',
      categoriaId: p.categoriaId, icone: p.icone, estoque: String(p.estoque), tempoPreparoMin: String(p.tempoPreparoMin), disponivel: p.disponivel, destaque: p.destaque,
    });
  };

  const salvar = async () => {
    const ok = await f.enviar(async d => {
      const dados = {
        nome: d.nome.trim(), descricao: d.descricao.trim(), preco: parseMoeda(d.preco), precoOriginal: d.precoOriginal.trim() ? parseMoeda(d.precoOriginal) : null,
        categoriaId: d.categoriaId, icone: d.icone, estoque: Number(d.estoque), tempoPreparoMin: Number(d.tempoPreparoMin), disponivel: d.disponivel, destaque: d.destaque,
      };
      if (dados.precoOriginal !== null && dados.precoOriginal <= dados.preco) throw new Error('O preço original deve ser maior que o preço promocional.');
      if (edicao === 'novo') prod.setData([...prod.data, await criarProduto(dados)]);
      else if (edicao) { const at = await atualizarProduto(edicao.id, dados); prod.setData(prod.data.map(p => (p.id === at.id ? at : p))); }
    });
    if (ok) setEdicao(null);
  };

  const alternar = async (p: Produto, campo: 'disponivel' | 'destaque') => {
    setErro(null);
    try { const at = await atualizarProduto(p.id, { [campo]: !p[campo] }); prod.setData(prod.data.map(x => (x.id === at.id ? at : x))); }
    catch (e) { setErro(mensagemDeErro(e)); }
  };

  const apagar = async () => {
    if (!excluindo) return;
    setApagando(true);
    try { await excluirProduto(excluindo.id); prod.setData(prod.data.filter(p => p.id !== excluindo.id)); setExcluindo(null); }
    catch (e) { setErro(mensagemDeErro(e)); setExcluindo(null); }
    finally { setApagando(false); }
  };

  const semCategorias = !cats.carregando && cats.data.length === 0;
  const nomeCat = (id: string) => cats.data.find(c => c.id === id)?.nome ?? '—';

  return (
    <div className="space-y-5">
      {prod.semApi && <AvisoSemApi />}
      <AlertaErro mensagem={erro} />
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1"><Campo placeholder="Buscar produto…" value={busca} onChange={setBusca} /></div>
        <Seletor value={catFiltro} onChange={setCatFiltro} placeholder="Todas as categorias" opcoes={cats.data.map(c => ({ valor: c.id, rotulo: c.nome }))} />
        <Botao disabled={semCategorias} onClick={() => abrir('novo')} title={semCategorias ? 'Crie uma categoria primeiro' : undefined}><Plus className="ico" aria-hidden /> Novo produto</Botao>
      </div>
      {semCategorias && !prod.semApi && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl px-4 py-3 text-sm text-yellow-800 flex items-center justify-between gap-3">
          <span>Crie ao menos uma categoria antes de cadastrar produtos.</span>
          <Botao pequeno variante="contorno" onClick={() => navegar('categorias')}>Ir para Categorias</Botao>
        </div>
      )}
      <div className="grid grid-cols-3 gap-3">
        <Indicador rotulo="Total" valor={prod.data.length} icone={UtensilsCrossed} />
        <Indicador rotulo="Ativos" valor={prod.data.filter(p => p.disponivel).length} icone={CircleCheck} />
        <Indicador rotulo="Destaques" valor={prod.data.filter(p => p.destaque).length} icone={Star} />
      </div>

      <Carga carregando={prod.carregando} erro={prod.erro} onTentar={prod.recarregar} vazio={lista.length === 0}
        iconeVazio={UtensilsCrossed} tituloVazio={prod.data.length ? 'Nenhum produto encontrado' : 'Seu cardápio está vazio'} textoVazio={prod.data.length ? 'Ajuste os filtros.' : 'Cadastre o primeiro produto para começar a vender.'}>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {lista.map(p => (
            <Cartao key={p.id} className={`overflow-hidden ${p.disponivel ? '' : 'opacity-70'}`}>
              <div className="relative h-28 flex items-center justify-center text-5xl bg-gray-50">
                {p.imagemUrl ? <img src={p.imagemUrl} alt={p.nome} className="w-full h-full object-cover" /> : <IconeComida chave={p.icone} nome={p.nome} size={28} className="text-[#174B7A]" />}
                <div className="absolute top-2 right-2 flex gap-1">{p.destaque && <Selo tom="amarelo"><Star className="ico" aria-hidden /> Destaque</Selo>}{!p.disponivel && <Selo>Inativo</Selo>}</div>
              </div>
              <div className="p-4">
                <div className="flex justify-between items-start mb-1 gap-2">
                  <h4 className="font-bold text-sm text-gray-800 flex-1">{p.nome}</h4>
                  <div className="text-right"><span className="font-black text-red-500 whitespace-nowrap">{moeda(p.preco)}</span>{p.precoOriginal ? <p className="text-xs text-gray-400 line-through">{moeda(p.precoOriginal)}</p> : null}</div>
                </div>
                <p className="text-xs text-gray-400 mb-1">{nomeCat(p.categoriaId)}</p>
                <p className="text-xs text-gray-500 mb-2 line-clamp-2">{p.descricao}</p>
                <div className="flex items-center gap-3 text-xs text-gray-400 mb-3 flex-wrap">
                  <Estrelas nota={p.nota} /><span><ShoppingBag className="ico" aria-hidden /> {p.totalVendas}</span><span><Timer className="ico" aria-hidden /> {p.tempoPreparoMin} min</span>
                  <span className={`font-semibold ${p.estoque > 0 ? 'text-green-500' : 'text-red-500'}`}>{p.estoque > 0 ? `${p.estoque} em estoque` : 'Sem estoque'}</span>
                </div>
                <div className="flex gap-2">
                  <Botao pequeno bloco variante={p.disponivel ? 'suave' : 'contorno'} onClick={() => alternar(p, 'disponivel')}>{p.disponivel ? 'Ativo' : 'Inativo'}</Botao>
                  <Botao pequeno bloco variante={p.destaque ? 'suave' : 'contorno'} onClick={() => alternar(p, 'destaque')}>{p.destaque ? 'Destaque' : 'Destacar'}</Botao>
                </div>
                <div className="flex gap-2 mt-2">
                  <Botao pequeno bloco variante="contorno" onClick={() => abrir(p)}><Pencil className="ico" aria-hidden /> Editar</Botao>
                  <Botao pequeno bloco variante="perigo" onClick={() => setExcluindo(p)}><Trash2 className="ico" aria-hidden /> Excluir</Botao>
                </div>
              </div>
            </Cartao>
          ))}
        </div>
      </Carga>

      {edicao && (
        <Modal titulo={edicao === 'novo' ? 'Novo produto' : 'Editar produto'} onFechar={() => setEdicao(null)} largura="lg">
          <div className="space-y-4">
            <Campo rotulo="Nome *" value={f.valores.nome} onChange={x => f.definir('nome', x)} erro={f.erros.nome} maxLength={80} />
            <AreaTexto rotulo="Descrição" rows={3} value={f.valores.descricao} onChange={x => f.definir('descricao', x)} erro={f.erros.descricao} maxLength={300} />
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Preço (R$) *" inputMode="decimal" placeholder="0,00" value={f.valores.preco} onChange={x => f.definir('preco', x)} erro={f.erros.preco} />
              <Campo rotulo="Preço original (R$)" inputMode="decimal" placeholder="Opcional" value={f.valores.precoOriginal} onChange={x => f.definir('precoOriginal', x)} erro={f.erros.precoOriginal} ajuda="Preencha para exibir como promoção" />
            </div>
            <Seletor rotulo="Categoria *" value={f.valores.categoriaId} onChange={x => f.definir('categoriaId', x)} erro={f.erros.categoriaId} placeholder="Selecione" opcoes={cats.data.map(c => ({ valor: c.id, rotulo: c.nome }))} />
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Estoque" inputMode="numeric" value={f.valores.estoque} onChange={x => f.definir('estoque', x.replace(/\D/g, ''))} erro={f.erros.estoque} />
              <Campo rotulo="Preparo (min)" inputMode="numeric" value={f.valores.tempoPreparoMin} onChange={x => f.definir('tempoPreparoMin', x.replace(/\D/g, ''))} erro={f.erros.tempoPreparoMin} />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-700 mb-2">Ícone</p>
              <div className="grid grid-cols-9 gap-1.5">
                {ICONES_COMIDA.map(e => <button key={e} type="button" onClick={() => f.definir('icone', e)} title={e} className={`h-9 rounded-xl flex items-center justify-center text-[#102D50] ${f.valores.icone === e ? 'bg-red-100 ring-2 ring-red-400' : 'bg-gray-50 hover:bg-gray-100'}`}><IconeComida chave={e} size={18} /></button>)}
              </div>
            </div>
            <div className="flex gap-6 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" className="accent-red-500" checked={f.valores.disponivel} onChange={e => f.definir('disponivel', e.target.checked)} /> Disponível</label>
              <label className="flex items-center gap-2"><input type="checkbox" className="accent-red-500" checked={f.valores.destaque} onChange={e => f.definir('destaque', e.target.checked)} /> Destaque</label>
            </div>
            <AlertaErro mensagem={f.erroGeral} />
            <div className="flex gap-3"><Botao variante="contorno" bloco onClick={() => setEdicao(null)}>Cancelar</Botao><Botao bloco carregando={f.enviando} onClick={salvar}>Salvar produto</Botao></div>
          </div>
        </Modal>
      )}
      {excluindo && <Confirmacao titulo="Excluir produto" mensagem={`Excluir "${excluindo.nome}" do cardápio? Esta ação não pode ser desfeita.`} rotuloConfirmar="Excluir" carregando={apagando} onCancelar={() => setExcluindo(null)} onConfirmar={apagar} />}
    </div>
  );
}
