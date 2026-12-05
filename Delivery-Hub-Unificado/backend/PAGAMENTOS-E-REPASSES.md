# Requisitos para PIX automático e repasses

Este documento descreve o que falta para pagamentos reais. A chave PIX estática (incluindo telefone) não comprova uma transferência e não deve liberar pedidos automaticamente. Não há credenciais Stone configuradas neste ambiente.

## Antes de habilitar produção

- Criar/validar a conta comercial Stone e confirmar com a Stone os produtos disponíveis para PIX, cartão de crédito, débito, vale-refeição e split para este modelo de marketplace.
- Obter credenciais separadas de sandbox e produção, identificadores de estabelecimento/recebedor e documentação atual do produto contratado. Guardar segredos em variáveis protegidas do deploy, nunca no navegador, repositório ou banco em texto aberto.
- Implementar criação de cobrança PIX dinâmica por pedido, com valor e referência imutáveis, QR Code e código copia-e-cola retornados pelo provedor. A cobrança deve expirar e ser consultável para conciliação.
- Configurar webhook HTTPS exclusivo do provedor. Validar assinatura/autenticidade, timestamp e idempotência; rejeitar eventos duplicados, fora de ordem ou de outro ambiente. Não confiar em redirecionamento do navegador como prova de pagamento.
- Só após confirmação autenticada, atualizar o pagamento de forma transacional e idempotente, registrar evento/auditoria e liberar o pedido à loja. Cobranças expiradas, recusadas, estornadas e contestadas precisam de estados explícitos.
- Para cartões e vale-refeição, usar a integração/adquirência habilitada pela Stone e tokenização hospedada pelo provedor. Não armazenar PAN, CVV ou dados completos do cartão.

## Repasses e conciliação

- Regras comerciais cadastradas: plano Simples — R$ 50/mês, 5% do subtotal dos produtos e 10% da taxa de entrega para DeliveryHub; os 90% restantes da taxa são destinados ao motoboy. Plano Avançado — R$ 100/mês, 5% do subtotal dos produtos para DeliveryHub e motoboy da plataforma.
- O cálculo dessas comissões gera cobranças/lançamentos da plataforma; ele não executa transferências bancárias nem split automático. A frota global e o repasse real ao motoboy ainda dependem da migração do modelo de entregadores e de integração contratada.
- Definir contratos, titularidade e KYC dos recebedores, comissão da plataforma, taxa de entrega, valor do motoboy, calendário de liquidação, reservas, estornos, chargebacks e responsabilidade por saldo negativo.
- Confirmar contratualmente se o produto Stone contratado permite split e cadastro de múltiplos recebedores. Não presumir que uma transferência bancária manual ou PIX estático seja split automático.
- Persistir referências do provedor, valores em centavos, moeda, beneficiário, estado e timestamps; garantir idempotência por operação. Nunca calcular repasse apenas com valores enviados pelo cliente.
- Criar rotina de conciliação entre pedidos, cobranças, liquidações, tarifas, estornos e extratos do provedor; sinalizar divergências sem marcar pagamentos como confirmados.
- Implementar trilha de auditoria, permissões administrativas, relatórios de saldo e testes de falha/repetição antes de liberar pagamentos reais.

## Testes de aceite

1. Em sandbox, criar cobrança e validar QR/copia-e-cola e valor exato.
2. Confirmar que pedido não aparece para produção antes do webhook confirmado.
3. Reenviar o mesmo webhook e confirmar que não duplica pedido, pagamento ou repasse.
4. Testar assinatura inválida, evento atrasado, pagamento expirado, estorno e indisponibilidade do provedor.
5. Reconciliar valores e tarifas do sandbox com o relatório do provedor.
6. Fazer piloto de baixo valor em produção, com credenciais protegidas, limites e procedimento de estorno.

Enquanto esses requisitos não estiverem implementados e validados, manter PIX automático e repasses desativados; confirmação manual não equivale a conciliação financeira.
