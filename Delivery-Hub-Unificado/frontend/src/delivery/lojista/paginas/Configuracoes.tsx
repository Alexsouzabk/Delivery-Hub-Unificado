import { useEffect, useState } from 'react';
import { atualizarLoja, alterarStatusLoja } from '../../services/lojista';
import { buscarCep } from '../../services/cliente';
import { useFormulario } from '../../lib/useFormulario';
import { regrasConta, v } from '../../lib/validators';
import { BANCOS, UFS } from '../../lib/referencias';
import { mascaraCEP, mascaraCNPJ, mascaraTelefone, parseMoeda, somenteDigitos } from '../../lib/format';
import { mensagemDeErro } from '../../lib/api';
import { AlertaErro, AlertaSucesso, AreaTexto, Botao, Campo, Cartao, Interruptor, Seletor } from '../../ui';
import { Loja } from '../../types/dominio';
import { PropsPagina } from '../LojistaApp';

const paraTexto = (n: number) => String(n).replace('.', ',');

const montar = (l: Loja | null) => ({
  nome: l?.nome ?? '', descricao: l?.descricao ?? '', culinaria: l?.culinaria ?? '', telefone: l?.telefone ? mascaraTelefone(l.telefone) : '', email: l?.email ?? '',
  cnpj: l?.cnpj ? mascaraCNPJ(l.cnpj) : '', cep: l?.endereco.cep ? mascaraCEP(l.endereco.cep) : '', logradouro: l?.endereco.logradouro ?? '', numero: l?.endereco.numero ?? '',
  complemento: l?.endereco.complemento ?? '', bairro: l?.endereco.bairro ?? '', cidade: l?.endereco.cidade ?? '', uf: l?.endereco.uf ?? '',
  horaAbertura: l?.horaAbertura ?? '10:00', horaFechamento: l?.horaFechamento ?? '23:00', tempoEntregaMin: l ? String(l.tempoEntregaMin) : '', taxaEntrega: l ? paraTexto(l.taxaEntrega) : '', pedidoMinimo: l ? paraTexto(l.pedidoMinimo) : '',
  banco: l?.dadosBancarios.banco ?? '', tipoConta: (l?.dadosBancarios.tipoConta ?? 'corrente') as string, agencia: l?.dadosBancarios.agencia ?? '', conta: l?.dadosBancarios.conta ?? '', digito: l?.dadosBancarios.digito ?? '', chavePix: l?.dadosBancarios.chavePix ?? '',
});

const regras = {
  nome: [v.min(2, 'Informe o nome do restaurante'), v.max(80)],
  culinaria: [v.obrigatorio('Informe o tipo de culinária')],
  telefone: [v.telefone()], email: [v.email()], cnpj: [v.cnpj()], cep: [v.cep()],
  logradouro: [v.obrigatorio('Informe a rua')], numero: [v.obrigatorio('Informe o número')], bairro: [v.obrigatorio('Informe o bairro')], cidade: [v.obrigatorio('Informe a cidade')], uf: [v.obrigatorio('Selecione o estado')],
  horaAbertura: [v.obrigatorio('Obrigatório')], horaFechamento: [v.obrigatorio('Obrigatório')],
  tempoEntregaMin: [v.numeroPositivo('Informe o tempo médio em minutos')],
  taxaEntrega: [(x: string) => (x.trim() !== '' && parseMoeda(x) >= 0 ? null : 'Informe a taxa (0 para grátis)')],
  pedidoMinimo: [(x: string) => (x.trim() !== '' && parseMoeda(x) >= 0 ? null : 'Informe o pedido mínimo (0 para nenhum)')],
  chavePix: [(x: string) => (x.trim() === '' ? null : v.pix()(x))],
};

export default function Configuracoes({ loja, aoAtualizarLoja }: PropsPagina) {
  const f = useFormulario(montar(loja), regras as never);
  const [ok, setOk] = useState<string | null>(null);
  const [erroStatus, setErroStatus] = useState<string | null>(null);
  const [buscandoCep, setBuscandoCep] = useState(false);
  useEffect(() => { f.resetar(montar(loja)); /* eslint-disable-next-line */ }, [loja?.id]);

  const preencherCep = async (cep: string) => {
    if (somenteDigitos(cep).length !== 8) return;
    setBuscandoCep(true);
    try { const e = await buscarCep(cep); f.setValores(a => ({ ...a, logradouro: e.logradouro ?? a.logradouro, bairro: e.bairro ?? a.bairro, cidade: e.cidade ?? a.cidade, uf: e.uf ?? a.uf })); }
    catch { /* o usuário pode preencher manualmente */ }
    finally { setBuscandoCep(false); }
  };

  const salvar = async () => {
    setOk(null);
    const sucesso = await f.enviar(async d => {
      if (d.horaAbertura === d.horaFechamento) throw new Error('Abertura e fechamento não podem ser iguais.');
      if (d.banco) {
        const regra = regrasConta[d.banco];
        const dig = somenteDigitos(d.conta).length;
        if (!/^\d{3,4}$/.test(d.agencia)) throw new Error('Agência inválida (3 ou 4 dígitos).');
        if (!d.conta || !d.digito) throw new Error('Informe o número da conta e o dígito.');
        if (regra) {
          const esperado = d.tipoConta === 'corrente' ? regra.corrente : regra.poupanca;
          if (esperado === null) throw new Error(`${d.banco} não aceita conta poupança para repasses.`);
          if (dig !== esperado) throw new Error(`A conta do ${d.banco} deve ter ${esperado} dígitos (sem o dígito verificador).`);
        }
      }
      const atualizada = await atualizarLoja({
        nome: d.nome.trim(), descricao: d.descricao.trim(), culinaria: d.culinaria.trim(), telefone: somenteDigitos(d.telefone), email: d.email.trim(), cnpj: somenteDigitos(d.cnpj),
        endereco: { cep: somenteDigitos(d.cep), logradouro: d.logradouro.trim(), numero: d.numero.trim(), complemento: d.complemento.trim(), bairro: d.bairro.trim(), cidade: d.cidade.trim(), uf: d.uf },
        horaAbertura: d.horaAbertura, horaFechamento: d.horaFechamento, tempoEntregaMin: Number(d.tempoEntregaMin), taxaEntrega: parseMoeda(d.taxaEntrega), pedidoMinimo: parseMoeda(d.pedidoMinimo),
        icone: loja?.icone ?? 'prato', logoUrl: loja?.logoUrl, capaUrl: loja?.capaUrl, aberta: loja?.aberta ?? false, aceitandoPedidos: loja?.aceitandoPedidos ?? false,
        dadosBancarios: { banco: d.banco, tipoConta: d.tipoConta as 'corrente' | 'poupanca', agencia: d.agencia, conta: d.conta, digito: d.digito, chavePix: d.chavePix.trim() || undefined },
      });
      aoAtualizarLoja(atualizada);
    });
    if (sucesso) setOk('Configurações salvas com sucesso.');
  };

  const alternar = async (campo: 'aberta' | 'aceitandoPedidos', valor: boolean) => {
    setErroStatus(null);
    try { aoAtualizarLoja(await alterarStatusLoja({ [campo]: valor })); } catch (e) { setErroStatus(mensagemDeErro(e)); }
  };

  const E = f.erros as Record<string, string | undefined>;
  const val = f.valores;
  const set = (c: keyof typeof val) => (x: string) => f.definir(c, x as never);

  return (
    <div className="space-y-6 max-w-4xl">
      <AlertaErro mensagem={erroStatus} />
      <Cartao className="p-6 space-y-4">
        <h3 className="font-bold text-gray-800">Funcionamento</h3>
        {([['aberta', 'Loja aberta', 'Aparece como aberta para os clientes.'], ['aceitandoPedidos', 'Aceitando pedidos', 'Pause temporariamente sem fechar a loja.']] as const).map(([c, t, s]) => (
          <div key={c} className="flex items-center justify-between gap-4"><div><p className="text-sm font-semibold text-gray-700">{t}</p><p className="text-xs text-gray-400">{s}</p></div>
            <Interruptor rotulo={t} ligado={!!loja?.[c]} onChange={x => alternar(c, x)} /></div>
        ))}
      </Cartao>

      <Cartao className="p-6 space-y-4">
        <h3 className="font-bold text-gray-800">Dados do restaurante</h3>
        <Campo rotulo="Nome *" value={val.nome} onChange={set('nome')} erro={E.nome} maxLength={80} />
        <AreaTexto rotulo="Descrição" rows={3} value={val.descricao} onChange={set('descricao')} maxLength={300} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Campo rotulo="Culinária *" placeholder="Ex.: Lanches • Pizzas" value={val.culinaria} onChange={set('culinaria')} erro={E.culinaria} />
          <Campo rotulo="CNPJ *" inputMode="numeric" value={val.cnpj} onChange={set('cnpj')} mascara={mascaraCNPJ} erro={E.cnpj} placeholder="00.000.000/0000-00" />
          <Campo rotulo="Telefone *" type="tel" value={val.telefone} onChange={set('telefone')} mascara={mascaraTelefone} erro={E.telefone} placeholder="(11) 99999-9999" />
          <Campo rotulo="E-mail *" type="email" value={val.email} onChange={set('email')} erro={E.email} />
        </div>
      </Cartao>

      <Cartao className="p-6 space-y-4">
        <h3 className="font-bold text-gray-800">Endereço</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Campo rotulo="CEP *" inputMode="numeric" value={val.cep} onChange={x => { set('cep')(x); void preencherCep(x); }} mascara={mascaraCEP} erro={E.cep} ajuda={buscandoCep ? 'Buscando endereço…' : undefined} placeholder="00000-000" />
          <div className="sm:col-span-2"><Campo rotulo="Rua *" value={val.logradouro} onChange={set('logradouro')} erro={E.logradouro} /></div>
          <Campo rotulo="Número *" value={val.numero} onChange={set('numero')} erro={E.numero} />
          <Campo rotulo="Complemento" value={val.complemento} onChange={set('complemento')} />
          <Campo rotulo="Bairro *" value={val.bairro} onChange={set('bairro')} erro={E.bairro} />
          <Campo rotulo="Cidade *" value={val.cidade} onChange={set('cidade')} erro={E.cidade} />
          <Seletor rotulo="Estado *" value={val.uf} onChange={set('uf')} erro={E.uf} placeholder="UF" opcoes={UFS.map(u => ({ valor: u, rotulo: u }))} />
        </div>
      </Cartao>

      <Cartao className="p-6 space-y-4">
        <h3 className="font-bold text-gray-800">Operação e entrega</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <Campo rotulo="Abre às *" type="time" value={val.horaAbertura} onChange={set('horaAbertura')} erro={E.horaAbertura} />
          <Campo rotulo="Fecha às *" type="time" value={val.horaFechamento} onChange={set('horaFechamento')} erro={E.horaFechamento} />
          <Campo rotulo="Tempo médio (min) *" inputMode="numeric" value={val.tempoEntregaMin} onChange={x => f.definir('tempoEntregaMin', x.replace(/\D/g, ''))} erro={E.tempoEntregaMin} />
          <Campo rotulo="Taxa de entrega (R$) *" inputMode="decimal" value={val.taxaEntrega} onChange={set('taxaEntrega')} erro={E.taxaEntrega} />
          <Campo rotulo="Pedido mínimo (R$) *" inputMode="decimal" value={val.pedidoMinimo} onChange={set('pedidoMinimo')} erro={E.pedidoMinimo} />
        </div>
      </Cartao>

      <Cartao className="p-6 space-y-4">
        <h3 className="font-bold text-gray-800">Dados bancários para repasse</h3>
        <p className="text-xs text-gray-500">A conta deve pertencer ao CNPJ do restaurante.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Seletor rotulo="Banco" value={val.banco} onChange={set('banco')} placeholder="Selecione" opcoes={BANCOS.map(b => ({ valor: b, rotulo: b }))} />
          <Seletor rotulo="Tipo de conta" value={val.tipoConta} onChange={set('tipoConta')} opcoes={[{ valor: 'corrente', rotulo: 'Conta corrente' }, { valor: 'poupanca', rotulo: 'Conta poupança' }]} />
          <Campo rotulo="Agência" inputMode="numeric" value={val.agencia} onChange={set('agencia')} mascara={x => somenteDigitos(x).slice(0, 4)} />
          <div className="flex gap-3"><div className="flex-1"><Campo rotulo="Conta" inputMode="numeric" value={val.conta} onChange={set('conta')} mascara={x => somenteDigitos(x).slice(0, 12)} /></div><div className="w-20"><Campo rotulo="Dígito" value={val.digito} onChange={set('digito')} mascara={x => x.slice(0, 1)} /></div></div>
          <div className="sm:col-span-2"><Campo rotulo="Chave PIX (opcional)" value={val.chavePix} onChange={set('chavePix')} erro={E.chavePix} ajuda="CPF, CNPJ, e-mail, telefone (+55…) ou chave aleatória" /></div>
        </div>
      </Cartao>

      <AlertaErro mensagem={f.erroGeral} />
      <AlertaSucesso mensagem={ok} />
      <div className="flex justify-end"><Botao carregando={f.enviando} onClick={salvar} className="min-w-48">Salvar alterações</Botao></div>
    </div>
  );
}
