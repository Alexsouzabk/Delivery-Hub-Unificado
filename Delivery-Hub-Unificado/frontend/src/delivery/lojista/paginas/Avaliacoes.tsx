import { MessageCircle, Reply, Star } from 'lucide-react';
import { useState } from 'react';
import { useAsync } from '../../lib/useAsync';
import { listarAvaliacoes, responderAvaliacao } from '../../services/lojista';
import { dataCurta } from '../../lib/format';
import { mensagemDeErro } from '../../lib/api';
import { Avaliacao } from '../../types/dominio';
import { AlertaErro, AreaTexto, Avatar, AvisoSemApi, Botao, Carga, Cartao, Chip, Indicador } from '../../ui';
import { PropsPagina } from '../LojistaApp';

export default function Avaliacoes({ loja }: PropsPagina) {
  const req = useAsync(s => listarAvaliacoes(s), [], [] as Avaliacao[]);
  const [filtro, setFiltro] = useState<'todas' | 'sem_resposta' | number>('todas');
  const [respondendo, setRespondendo] = useState<string | null>(null);
  const [texto, setTexto] = useState('');
  const [erroCampo, setErroCampo] = useState<string | undefined>();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const lista = req.data.filter(a => filtro === 'todas' ? true : filtro === 'sem_resposta' ? !a.resposta : a.nota === filtro);
  const media = req.data.length ? req.data.reduce((s, a) => s + a.nota, 0) / req.data.length : null;

  const enviar = async (id: string) => {
    if (texto.trim().length < 3) { setErroCampo('Escreva uma resposta com pelo menos 3 caracteres'); return; }
    setEnviando(true); setErro(null);
    try { const at = await responderAvaliacao(id, texto.trim()); req.setData(req.data.map(a => (a.id === id ? at : a))); setRespondendo(null); setTexto(''); }
    catch (e) { setErro(mensagemDeErro(e)); }
    finally { setEnviando(false); }
  };

  return (
    <div className="space-y-5">
      {req.semApi && <AvisoSemApi />}
      <AlertaErro mensagem={erro} />
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <Indicador icone={Star} rotulo="Nota média" valor={media != null ? media.toFixed(1).replace('.', ',') : loja?.nota != null ? loja.nota.toFixed(1).replace('.', ',') : '—'} />
        <Indicador icone={MessageCircle} rotulo="Avaliações" valor={req.data.length} />
        <Indicador icone={Reply} rotulo="Sem resposta" valor={req.data.filter(a => !a.resposta).length} />
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        <Chip ativo={filtro === 'todas'} onClick={() => setFiltro('todas')}>Todas</Chip>
        <Chip ativo={filtro === 'sem_resposta'} onClick={() => setFiltro('sem_resposta')}>Sem resposta</Chip>
        {[5, 4, 3, 2, 1].map(n => <Chip key={n} ativo={filtro === n} onClick={() => setFiltro(n)}>{n} <Star className="ico" aria-hidden /></Chip>)}
      </div>
      <Carga carregando={req.carregando} erro={req.erro} onTentar={req.recarregar} vazio={lista.length === 0} iconeVazio={Star} tituloVazio="Nenhuma avaliação por aqui" textoVazio="As avaliações dos clientes aparecerão após as primeiras entregas.">
        <div className="space-y-4">
          {lista.map(a => (
            <Cartao key={a.id} className="p-5">
              <div className="flex gap-3">
                <Avatar nome={a.clienteNome} />
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-start gap-2">
                    <div><p className="font-semibold text-gray-800">{a.clienteNome}</p><p className="text-xs text-gray-400">{dataCurta(a.criadoEm)} · {a.itens}</p></div>
                    <span className="inline-flex gap-0.5">{Array.from({ length: a.nota }, (_, k) => <Star key={k} size={14} className="fill-[#58A9E8] text-[#58A9E8]" />)}</span>
                  </div>
                  <p className="text-sm text-gray-600 mt-2">{a.comentario}</p>
                  {a.resposta ? (
                    <div className="mt-3 bg-gray-50 border-l-4 border-red-400 rounded-r-xl px-4 py-3"><p className="text-xs font-semibold text-gray-500 mb-1">Resposta do restaurante</p><p className="text-sm text-gray-700">{a.resposta}</p></div>
                  ) : respondendo === a.id ? (
                    <div className="mt-3 space-y-2">
                      <AreaTexto rows={3} value={texto} onChange={x => { setTexto(x); setErroCampo(undefined); }} erro={erroCampo} maxLength={500} placeholder="Escreva uma resposta educada e objetiva…" />
                      <div className="flex gap-2"><Botao pequeno variante="contorno" onClick={() => { setRespondendo(null); setTexto(''); }}>Cancelar</Botao><Botao pequeno carregando={enviando} onClick={() => enviar(a.id)}>Enviar resposta</Botao></div>
                    </div>
                  ) : <Botao pequeno variante="suave" className="mt-3" onClick={() => { setRespondendo(a.id); setTexto(''); setErroCampo(undefined); }}><Reply className="ico" aria-hidden /> Responder</Botao>}
                </div>
              </div>
            </Cartao>
          ))}
        </div>
      </Carga>
    </div>
  );
}
