import { useCallback, useEffect, useRef, useState } from 'react';
import { API_CONFIGURADA } from '../config';
import { mensagemDeErro } from './api';

/**
 * Carrega dados da API com estados explícitos de carregamento/erro.
 * Sem API configurada, não inventa dados: devolve `semApi = true` e `data = inicial`.
 */
export function useAsync<T>(carregar: (sinal: AbortSignal) => Promise<T>, deps: unknown[], inicial: T) {
  const [data, setData] = useState<T>(inicial);
  const [carregando, setCarregando] = useState(API_CONFIGURADA);
  const [erro, setErro] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const fnRef = useRef(carregar);
  fnRef.current = carregar;

  useEffect(() => {
    if (!API_CONFIGURADA) { setCarregando(false); return; }
    const ctrl = new AbortController();
    setCarregando(true); setErro(null);
    fnRef.current(ctrl.signal)
      .then(r => { if (!ctrl.signal.aborted) setData(r); })
      .catch(e => { if (!ctrl.signal.aborted && (e as Error).name !== 'AbortError') setErro(mensagemDeErro(e)); })
      .finally(() => { if (!ctrl.signal.aborted) setCarregando(false); });
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const recarregar = useCallback(() => setTick(t => t + 1), []);
  return { data, setData, carregando, erro, recarregar, semApi: !API_CONFIGURADA };
}
