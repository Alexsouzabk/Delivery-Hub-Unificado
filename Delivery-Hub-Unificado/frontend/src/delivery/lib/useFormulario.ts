import { useCallback, useState } from 'react';
import { ApiError } from './api';
import { Erros, Regras, semErros, validar } from './validators';

/**
 * Estado de formulário com validação real.
 * - `enviar(fn)` valida, bloqueia envio duplo e traduz erros 422 da API para os campos.
 */
export function useFormulario<T extends Record<string, string | boolean>>(inicial: T, regras: Regras<T>) {
  const [valores, setValores] = useState<T>(inicial);
  const [erros, setErros] = useState<Erros<T>>({});
  const [enviando, setEnviando] = useState(false);
  const [erroGeral, setErroGeral] = useState<string | null>(null);

  const definir = useCallback(<K extends keyof T>(campo: K, valor: T[K]) => {
    setValores(a => ({ ...a, [campo]: valor }));
    setErros(e => { if (!e[campo]) return e; const n = { ...e }; delete n[campo]; return n; });
  }, []);

  const validarTudo = useCallback(() => {
    const e = validar(valores, regras);
    setErros(e);
    return semErros(e);
  }, [valores, regras]);

  const enviar = useCallback(async (fn: (v: T) => Promise<void>) => {
    setErroGeral(null);
    if (!validarTudo() || enviando) return false;
    setEnviando(true);
    try { await fn(valores); return true; }
    catch (e) {
      if (e instanceof ApiError) {
        if (Object.keys(e.campos).length) setErros(e.campos as Erros<T>);
        setErroGeral(e.message);
      } else setErroGeral(e instanceof Error ? e.message : 'Ocorreu um erro inesperado.');
      return false;
    } finally { setEnviando(false); }
  }, [validarTudo, valores, enviando]);

  const resetar = useCallback((novo?: T) => { setValores(novo ?? inicial); setErros({}); setErroGeral(null); }, [inicial]);

  return { valores, erros, enviando, erroGeral, definir, enviar, validarTudo, resetar, setErros, setValores };
}
