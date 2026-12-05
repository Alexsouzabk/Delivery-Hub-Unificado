# DeliveryHub ERP — backend/API

O backend agora é API-only: as páginas e componentes de interface do Next.js foram removidos. A interface ativa está em `../frontend`.

No momento, os Route Handlers REST cobrem saúde, webhook de pagamentos e autenticação. Os endpoints de negócio que o frontend consome ainda precisam ser migrados para Route Handlers; consulte `../README-INTEGRACAO.md` para o estado da integração. As seções abaixo documentam regras e funcionalidades de domínio implementadas nos módulos, não rotas de interface disponíveis.

Marketplace de delivery multiloja + PDV + ERP. As Fases 1 a 4 entregam a fundação multi-tenant, marketplace, checkout,
pedidos, KDS, PDV em dinheiro, caixa, estoque, funcionários e controles financeiros/relatórios. A Fase 5 adiciona
cadastro, despacho e acompanhamento de motoboys.

## Requisitos
- Node.js 22+, pnpm (`npm i -g pnpm`)
- Docker Desktop (PostgreSQL 16 e Redis 7)

## Primeira execução (Windows / PowerShell)
```powershell
pnpm install
Copy-Item .env.example .env        # substitua todos os valores de exemplo por segredos locais
docker compose up -d               # sobe postgres + redis (cria a role deliveryhub_app)
pnpm db:migrate                    # aplica as migrations (usa DATABASE_ADMIN_URL)
pnpm db:seed                       # permissões, papéis, categorias e o 1º administrador
pnpm dev                           # http://localhost:3000
```
As senhas nas URLs PostgreSQL precisam estar percent-encoded se contiverem caracteres reservados. `DATABASE_ADMIN_URL` usa `POSTGRES_USER`/`POSTGRES_PASSWORD`; `DATABASE_URL` usa `deliveryhub_app`/`APP_DB_PASSWORD`.
O primeiro administrador é criado com `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`. As antigas telas administrativas foram removidas; a criação e gestão de contas aguardam os respectivos endpoints REST.

## Fases 1 e 2 entregues
- Plataforma: `/admin/lojas` lista lojas, permite aprovar ou suspender; criação administrativa produz lojas pendentes.
- Gestão da loja: `/loja/configuracoes` mantém perfil, endereço, taxas, prazo e disponibilidade; `/loja/categorias` associa categorias globais; `/loja/produtos` mantém o cardápio, incluindo tempo estimado de preparo por produto (padrão de 20 minutos).
- Marketplace: `/marketplace` pesquisa lojas por nome/cidade e categoria; apenas lojas aprovadas de contas ativas são publicadas. `/marketplace/{tenantSlug}/{storeSlug}` mostra produtos disponíveis.
- Clientes: `/marketplace/cadastrar`, `/marketplace/login` e `/marketplace/conta` oferecem cadastro/login, sessão dedicada e criação/exclusão de endereços, com um endereço padrão por cliente.
- Parceiros: `/cadastro/motoboy` e `/cadastro/empresa` recebem solicitações públicas, limitadas por IP/e-mail e sujeitas à análise; a equipe consulta e atualiza o andamento em `/admin/cadastros`. Dados bancários e documentos não são solicitados no formulário inicial.
- Isolamento: lojas e catálogo mantêm RLS por tenant; a leitura pública fica restrita ao escopo anônimo e a lojas aprovadas; clientes só leem e alteram os próprios endereços.

## Fase 3 entregue
- Sacola persistida no navegador e compartilhada entre lojas em `/marketplace/sacola`; o checkout exige autenticação e um endereço salvo do cliente.
- O servidor revalida loja aprovada/ativa e aberta, produtos disponíveis, preços, taxa, pedido mínimo e titularidade do endereço. A estimativa do pedido soma o prazo atual da loja ao maior tempo de preparo entre os produtos. A confirmação cria um pedido por loja em uma única transação, com proteção idempotente por chave de checkout.
- `/marketplace/pedidos` exibe status, itens, totais, endereço, histórico e notificações do cliente. Cada pedido mantém snapshots dos itens e endereço para preservar o histórico.
- `/loja/pedidos` oferece o KDS com transições controladas no servidor: recebido → confirmado → em preparação → pronto → aguardando motoboy. Cancelamentos exigem motivo; cada alteração grava histórico, auditoria e notificações.
- `/loja/notificacoes` lista avisos internos da loja e permite marcá-los como lidos. Notificações do cliente aparecem nos detalhes do pedido. O KDS atualiza a cada 7 segundos e repete um alerta sonoro após o usuário ativar o som no navegador, enquanto houver pedido novo aguardando confirmação.
- Ao iniciar o preparo ou marcar o pedido aguardando motoboy, o sistema tenta oferecer automaticamente a corrida a um motoboy disponível já vinculado à loja. Quando o motoboy confirma a retirada na loja, o sistema gera um código numérico de 5 dígitos e envia ao cliente em uma notificação privada; o código não é exibido ao motoboy nem à loja. O cliente informa o código ao motoboy na entrega; após 5 tentativas erradas a entrega é bloqueada. Em vendas de PDV (sem conta de cliente), o código é gerado no despacho e exibido uma única vez para a loja repassar ao cliente. A tela de gestão da loja ainda mantém o despacho manual como fallback.
- O pagamento permanece `não processado`; não há cobrança nem confirmação simulada. A Fase 5 integra etapas de delivery ao KDS e ao histórico do cliente. Não há push, e-mail ou atualização em tempo real: atualize a tela para consultar novas alterações.

## Fase 4 entregue — PDV e ERP
- `/loja/pdv` registra venda presencial, retirada ou delivery somente depois de dinheiro recebido fisicamente. O servidor usa preços atuais, exige saldo de estoque, calcula troco e grava venda, itens, movimento de caixa, baixa de estoque, histórico e auditoria numa transação idempotente.
- Vendas do PDV aparecem junto aos pedidos do marketplace no KDS. Presencial e retirada podem ser concluídos pela cozinha; delivery segue para motoboy. Cancelamentos de venda exigem permissão, motivo, caixa aberto e registram devolução em dinheiro e restauração de estoque.
- `/loja/caixa` abre um caixa por loja, registra fundo inicial, suprimentos/retiradas e fechamento com valor esperado, contagem física e diferença. O saldo esperado considera vendas líquidas, estornos e os demais movimentos em dinheiro.
- `/loja/estoque` controla saldo por produto, mínimo, entradas, saídas, perdas e ajustes, mantendo histórico. Vendas e cancelamentos do PDV alteram o estoque atomicamente.
- `/loja/funcionarios` cria acessos internos com senha inicial definida pelo proprietário/gerente autorizado, função de sistema e ativação/desativação. O papel de gerente só pode ser concedido pelo proprietário; não há convite ou redefinição de senha por e-mail.
- `/loja/financeiro` mantém contas a pagar/receber. Baixa em dinheiro exige caixa aberto e gera movimento; baixa manual é somente um registro interno, não uma confirmação bancária ou de pagamento externo. `/loja/relatorios` consolida vendas em dinheiro, devoluções, contas pendentes e estoque baixo.
- O caixa é único por loja e fica aberto até um usuário autorizado fechá-lo. Estoque precisa ser cadastrado antes da venda; produtos sem saldo não podem ser vendidos no PDV.
- Limites: sem pagamento por cartão/Pix, integração bancária, conciliação, impressora, descontos, exportação contábil, relatórios históricos avançados ou alertas em tempo real. Essas integrações não são simuladas.

Cupons, adicionais/variações e processamento de pagamentos continuam planejados para fases posteriores.

## Fase 5 entregue — Motoboys
- `/loja/motoboys` cadastra motoboys próprios ou terceirizados, ativa/desativa o acesso, revisa documentos e despacha pedidos do marketplace ou vendas delivery do PDV que estejam aguardando motoboy no KDS.
- `/motoboy` e as abas de corridas, documentos e ganhos formam a interface móvel instalável (PWA). Para ficar disponível, o motoboy precisa ter identidade, habilitação e documento do veículo aprovados e dentro da validade. A tela inicial consulta atualizações a cada 7 segundos e repete alerta sonoro após ativação, enquanto uma oferta aguarda aceite.
- A corrida registra aceite/recusa, coleta, saída para entrega e conclusão. Cada etapa atualiza o status do pedido do marketplace ou da venda do PDV; no marketplace, o cliente recebe notificações internas.
- O comprovante de entrega exige nome do recebedor e código aleatório de confirmação, armazenado somente como hash e bloqueado após cinco tentativas incorretas. O código é mostrado uma única vez à loja ao despachar, para compartilhamento manual com o cliente.
- Ganhos são valores manuais definidos por corrida e aparecem como registros informativos; não há cálculo de rota, pagamento ou confirmação de repasse.
- Planos base: Simples (R$ 50/mês; 5% do subtotal e 10% da taxa de entrega para DeliveryHub) e Avançado (R$ 100/mês; 5% do subtotal para DeliveryHub e frota da plataforma). As cobranças são lançamentos administrativos; split/transferência financeira automática e frota global ainda dependem da integração de pagamentos e migração operacional.
- Limites: documentos armazenam somente tipo, referência, validade e revisão, sem upload de arquivos; não há GPS, rastreamento, mapas, rotas, push ou operação offline. A PWA não armazena em cache dados privados; o alerta sonoro depende de ativação explícita e da tela permanecer aberta.

Outros comandos: `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm db:generate` (após mudar o schema).
Se o volume do Postgres já existia antes de definir `APP_DB_PASSWORD`, o script de init não roda de novo: `docker compose down -v` (apaga os dados locais).
Os testes de integração (`tests/*.integration.test.ts`) usam o banco do `.env` e exigem `pnpm db:migrate` e `pnpm db:seed` antes. Sem as variáveis, são ignorados.

## Como o isolamento funciona
1. O servidor resolve `AuthContext` (usuário, escopo, tenant, permissões) a partir do cookie de sessão. O navegador nunca envia `tenant_id`.
2. Toda consulta de negócio roda em `withRls(ctx, tx => ...)` (`src/db/index.ts`), que abre transação e fixa `app.scope`, `app.tenant_id`, `app.user_id` com `set_config(..., true)` (expiram no fim da transação).
3. O PostgreSQL aplica políticas RLS a tenants, lojas, papéis, auditoria, catálogo e dados dos clientes. A leitura pública de catálogo só vale sem contexto de tenant (escopo anônimo/vazio), e só inclui lojas aprovadas de tenants ativos. A aplicação conecta como `deliveryhub_app`: não é dona das tabelas, não é superuser e não tem `BYPASSRLS`. Em produção, `instrumentation.ts` recusa iniciar se a role puder ignorar RLS.
4. Os serviços ainda filtram por tenant e checam permissão (`requirePermission`): defesa em profundidade.
5. `audit_logs` é append-only (a role da aplicação só tem SELECT/INSERT) e é gravada na mesma transação da operação.

Limite honesto: as variáveis de contexto são definidas pela própria aplicação. Um bug que chame `withRls` com tenant errado, ou uma injeção SQL que execute `set_config`, ainda poderia atravessar o RLS. O Drizzle usa consultas parametrizadas e o contexto só é montado em `rlsFromContext`/`loadAuthContext`; mantenha esse padrão nas próximas fases.
`users`, `sessions`, `customer_sessions` e o catálogo de papéis/permissões não têm RLS porque são consultados antes de conhecer o tenant; sessões internas são operadas pelo módulo `auth` e sessões de clientes pelo módulo `customers`.

## Autenticação
Argon2id; token de sessão aleatório (256 bits) com só o SHA-256 no banco; cookie `HttpOnly`, `SameSite=Lax`, `Secure` em produção; sessão de 7 dias com renovação deslizante; mensagem de erro genérica e verificação de senha com tempo equalizado para e-mail inexistente; rate limit no Redis (20 tentativas/10 min por IP, 5/15 min por e-mail) com **fail closed** (Redis fora = login negado).
Os Route Handlers de login/logout/sessão estão em `src/app/api/v1/auth`. A validação de perfil usa os papéis persistidos e não aceita papel fornecido pelo navegador como autorização.

## Diferenças em relação ao desenho apresentado
- `customer_sessions` é separada de `sessions` e armazena somente o hash do token. O modelo de clientes/endereço já está em uso na Fase 2.
- `store_settings` cobre perfil público e parâmetros básicos de entrega; `platform_settings` segue para fase futura.
- Sem `relations.ts`: consultas relacionais usam os joins explícitos do Drizzle.
- O cabeçalho ainda não tem busca global ou contador de notificações; as telas de notificações e pedidos já exibem dados persistidos.
- Um usuário de loja atua em **um** tenant (o primeiro vínculo). Seletor de tenant fica para fase futura.
- shadcn/ui: componentes no padrão shadcn (Radix + cva + tailwind-merge) escritos à mão, mais `components.json`. O CLI do shadcn não foi executado; `pnpm dlx shadcn@latest add <componente>` funciona a partir daqui.
- Clientes usam autenticação/sessões próprias para o marketplace. Motoboys usam uma interface e permissões isoladas do painel da loja.

## Limitações conhecidas / pendências
- Sem MFA, recuperação de senha e troca de senha.
- IP do cliente vem de `x-forwarded-for`; só é confiável atrás de proxy que o sobrescreva. Configure isso no deploy.
- CSP usa `'unsafe-inline'` em scripts (exigência do Next sem nonce). Endurecer com nonce depois.
- Sem convite por e-mail, redefinição/troca de senha e papéis customizados para funcionários.
- Sem horário semanal de funcionamento, busca por distância, upload de imagens, adicionais/variações, cupons, processamento de pagamento ou atualizações em tempo real; esses itens são planejados para fases posteriores.
- Sem teste de carga, sem teste de interface em navegador e sem CI.
- Chave de criptografia de credenciais de pagamento (Fase 7) ainda não existe.
- PIX automático, pagamentos por cartão e repasses ainda não estão habilitados. Requisitos e testes de aceite: [PAGAMENTOS-E-REPASSES.md](./PAGAMENTOS-E-REPASSES.md).


# PROJETO: DELIVERYHUB ERP
## Marketplace de delivery multiloja + PDV + ERP + logística inteligente

Atue como um engenheiro de software sênior, arquiteto de sistemas, especialista em Next.js, TypeScript, PostgreSQL, Drizzle ORM, marketplaces, sistemas financeiros, PDV, logística e plataformas SaaS multi-tenant.

Sua missão é projetar e desenvolver o **DeliveryHub ERP**, uma plataforma profissional de delivery com marketplace de múltiplas lojas, sistema individual de PDV e ERP para cada estabelecimento, gestão de motoboys, pagamentos integrados diretamente às lojas e otimização inteligente de entregas.

O sistema deve ter arquitetura escalável, segura, modular e preparada para operação comercial real.

---

# 1. TECNOLOGIAS OBRIGATÓRIAS

O ambiente será:

- Next.js com App Router.
- React.
- TypeScript com tipagem rigorosa.
- PostgreSQL como banco de dados.
- Drizzle ORM para consultas e migrations.
- Tailwind CSS.
- Componentes reutilizáveis, com biblioteca visual consistente.
- Zod para validação.
- Autenticação segura com sessões.
- API Routes / Route Handlers do Next.js.
- Server Actions quando forem apropriadas.
- PWA para a interface de motoboys.
- Leaflet e OpenStreetMap para mapas, quando adequados.
- Integração com APIs externas de geolocalização, rotas, clima e pagamentos.
- pnpm como gerenciador de pacotes, salvo justificativa técnica.

Não utilizar PHP, MySQL, Laravel ou outras tecnologias incompatíveis com esta arquitetura.

Não utilizar JavaScript sem tipagem em módulos centrais. Priorizar TypeScript.

Não criar uma aplicação monolítica desorganizada. Separar domínio, infraestrutura, componentes e regras de negócio.

## Arquitetura sugerida

- Next.js App Router para aplicação web.
- PostgreSQL como fonte única da verdade.
- Drizzle ORM para acesso ao banco.
- Serviços independentes para pagamentos, logística, notificações e cálculos financeiros.
- Camada de integração para fornecedores externos.
- Controle multi-tenant no servidor.
- Componentes compartilhados entre os módulos.

---

# 2. IDENTIDADE VISUAL

Criar um painel SaaS profissional, moderno e consistente.

## Paleta

- Azul-marinho principal: #102D50
- Azul institucional: #174B7A
- Azul médio: #287BB8
- Azul claro: #DCEEFF
- Azul de destaque: #58A9E8
- Branco: #FFFFFF
- Fundo: #F4F7FB
- Texto: #1C2938
- Texto secundário: #718096
- Bordas: #E2EAF2

## Layout

- Sidebar azul-marinho.
- Cabeçalho superior com busca, notificações e perfil.
- Área principal clara.
- Cards brancos para indicadores e informações.
- Tabelas profissionais.
- Gráficos financeiros.
- Formulários organizados.
- Ícones consistentes.
- Bordas discretas e sombras leves.
- Responsividade para desktop, tablet e celular.

O sistema deve parecer um ERP comercial profissional, e não um template genérico.

A interface deverá adaptar-se às permissões do usuário.

---

# 3. MODELO DE NEGÓCIO

O DeliveryHub será um marketplace multiloja.

A plataforma permitirá que vários estabelecimentos vendam produtos e recebam pedidos pelo mesmo marketplace.

Cada estabelecimento terá seu próprio ambiente de gestão, incluindo:

- PDV.
- ERP.
- Produtos.
- Estoque.
- Funcionários.
- Caixa.
- Financeiro.
- Pedidos.
- Cozinha.
- Entregadores.
- Relatórios.
- Integrações de pagamento.

## Receita do DeliveryHub

A monetização terá dois componentes:

1. Mensalidade por PDV e ERP contratado.
2. Comissão baixa sobre os pedidos, conforme contrato comercial.

A plataforma deverá permitir configurar:

- Mensalidade do PDV.
- Mensalidade do ERP.
- Mensalidade de módulos adicionais.
- Comissão percentual por loja.
- Comissão diferenciada por categoria, quando autorizado.
- Período de teste.
- Descontos e planos.
- Inadimplência e bloqueio controlado de funcionalidades.
- Histórico de cobranças e pagamentos.

A mensalidade e a comissão deverão ser contabilizadas separadamente.

Não descontar automaticamente valores dos recebimentos das lojas sem que exista uma estrutura de pagamento contratualmente adequada.

---

# 4. MULTI-TENANCY

A arquitetura deverá atender diversas lojas com isolamento rigoroso dos dados.

Cada loja terá seu próprio tenant ou contexto de estabelecimento.

Implementar:

- Identificação do tenant no servidor.
- Autorização por loja.
- Controle de acesso por função.
- Consultas sempre limitadas ao tenant autorizado.
- Proteção contra acesso cruzado por alteração de IDs.
- Auditoria de operações.
- Separação entre administrador da plataforma e administrador da loja.

Nenhuma loja poderá visualizar dados privados de outra.

O administrador central terá acesso global somente conforme suas permissões.

Não confiar em tenant_id enviado pelo navegador. A identificação e autorização deverão ser verificadas no servidor.

---

# 5. TIPOS DE USUÁRIOS

Criar permissões para:

- Administrador da plataforma.
- Suporte da plataforma.
- Proprietário da loja.
- Gerente.
- Caixa.
- Atendente.
- Cozinha.
- Estoquista.
- Financeiro.
- Motoboy próprio da loja.
- Motoboy terceirizado.
- Cliente.

Cada usuário deverá enxergar apenas os módulos autorizados.

---

# 6. MARKETPLACE DO CLIENTE

Criar uma experiência semelhante aos grandes marketplaces de delivery.

Funcionalidades:

- Cadastro e login.
- Perfil do cliente.
- Endereços.
- Localização.
- Listagem de lojas.
- Pesquisa de estabelecimentos.
- Filtros por categoria.
- Filtros por distância.
- Lojas abertas e fechadas.
- Cardápios.
- Produtos.
- Adicionais.
- Variações.
- Observações.
- Carrinho.
- Cupons.
- Taxa de entrega.
- Checkout.
- Pagamentos.
- Acompanhamento do pedido.
- Histórico.
- Avaliações.

O carrinho deverá respeitar a separação por loja.

Caso o cliente compre de duas lojas, o sistema deverá criar pedidos independentes, com cobranças e destinatários de pagamento devidamente separados.

Não misturar os valores de estabelecimentos diferentes em uma única cobrança sem uma estrutura de split compatível.

---

# 7. PDV E ERP INDIVIDUAL POR LOJA

Cada estabelecimento terá seu próprio painel administrativo.

## PDV

- Venda presencial.
- Venda para retirada.
- Venda por delivery.
- Busca de produtos.
- Adicionais e variações.
- Descontos autorizados.
- Múltiplas formas de pagamento.
- Impressão de comprovante.
- Abertura de caixa.
- Fechamento de caixa.
- Sangria.
- Suprimento.
- Histórico de vendas.
- Cancelamentos.
- Controle de operadores.

## Produtos

- Cadastro.
- Categorias.
- Fotos.
- Preços.
- Custo.
- Margem.
- Variações.
- Adicionais.
- Disponibilidade.
- Ficha técnica.
- Controle de estoque.

## Estoque

- Entrada.
- Saída.
- Ajuste.
- Perdas.
- Inventário.
- Estoque mínimo.
- Histórico de movimentação.
- Baixa automática por venda.
- Alertas de reposição.

## Financeiro

- Contas a pagar.
- Contas a receber.
- Despesas.
- Receitas.
- Fluxo de caixa.
- Taxas de pagamento.
- Comissões da plataforma.
- Valores de entrega.
- Relatórios.
- Conciliação financeira.

## Funcionários

- Cadastro.
- Cargos.
- Permissões.
- Registro de atividade.
- Histórico de operações.

---

# 8. COZINHA E GERENCIAMENTO DE PEDIDOS

Criar painel KDS para a cozinha.

Fluxo:

1. Pedido recebido.
2. Pedido confirmado.
3. Em preparação.
4. Pronto.
5. Aguardando motoboy.
6. Retirado.
7. Em trânsito.
8. Entregue.

Também permitir:

- Cancelamento autorizado.
- Motivo de cancelamento.
- Tempo de preparação.
- Alertas de atraso.
- Notificações.
- Histórico completo de alterações.

Os status deverão ser controlados pelo servidor, com regras explícitas de transição.

---

# 9. SISTEMA DE MOTObOYS

O DeliveryHub deverá aceitar dois modelos:

## Motoboys próprios

- Cadastrados pela loja.
- Vinculados ao estabelecimento.
- Gerenciados pelo gerente.
- Disponibilidade.
- Histórico.
- Corridas.
- Valores recebidos.

## Motoboys terceirizados

- Cadastro independente.
- Disponibilidade.
- Área de atuação.
- Histórico.
- Avaliações.
- Documentos.
- Veículos.
- Corridas.
- Ganhos.

## Cadastro e documentação

Permitir cadastrar:

- Nome.
- Telefone.
- CPF.
- CNH.
- Categoria.
- Documento do veículo.
- Placa.
- Tipo de veículo.
- Foto de perfil.
- Documentos exigidos.
- Validade dos documentos.
- Situação de aprovação.

Os requisitos legais de motofrete, trânsito, seguros, documentação e regras municipais deverão ser verificados conforme legislação brasileira vigente na implantação. Não presumir que o simples cadastro de documentos representa conformidade legal.

---

# 10. REMUNERAÇÃO DOS MOTOBOYS

Implementar um sistema de remuneração por quilômetro com ajuste climático.

## Tarifas iniciais

- Tempo seco: R$ 3,00 por quilômetro.
- Com chuva: R$ 6,00 por quilômetro.

Esses valores deverão ser configuráveis pela administração autorizada.

## Exemplo

| Distância | Seco | Chuva |
|---|---:|---:|
| 2 km | R$ 6,00 | R$ 12,00 |
| 3 km | R$ 9,00 | R$ 18,00 |
| 5 km | R$ 15,00 | R$ 30,00 |
| 8 km | R$ 24,00 | R$ 48,00 |

## Variáveis da corrida

O cálculo deverá considerar:

- Distância real ou estimada da rota.
- Tempo estimado.
- Tempo efetivo.
- Condição climática.
- Horário.
- Região.
- Valor mínimo de corrida, configurável.
- Adicionais autorizados.
- Eventuais regras de espera.

A regra inicial confirmada é o valor por quilômetro. O tempo deverá ser registrado e utilizado na avaliação operacional. Não acrescentar pagamento por minuto automaticamente sem configuração e aprovação da regra comercial.

## Clima

Integrar com um serviço meteorológico para identificar chuva na região da corrida.

A decisão de aplicar tarifa de chuva deverá:

- Ter registro da fonte consultada.
- Considerar a região e horário.
- Registrar o momento da consulta.
- Permitir ajuste manual por usuário autorizado.
- Guardar o valor aplicado na corrida.
- Não alterar corridas já aceitas quando a tarifa for modificada.

Se não houver acesso à API climática, não inventar uma condição meteorológica. Usar configuração manual autorizada ou regra de contingência claramente identificada.

## Exibição para o motoboy

Antes de aceitar a corrida, exibir:

- Loja.
- Destino.
- Distância estimada.
- Tempo estimado.
- Condição climática considerada.
- Valor total da corrida.
- Forma de recebimento.

O motoboy deverá visualizar o valor antes de aceitar.

---

# 11. DISTRIBUIÇÃO AUTOMÁTICA E ROTAS

Criar um módulo de logística inteligente.

O sistema deverá:

- Identificar motoboys disponíveis.
- Considerar distância até a loja.
- Considerar tempo de deslocamento.
- Considerar tempo de preparação do pedido.
- Considerar destino.
- Considerar capacidade do motoboy.
- Considerar região de atendimento.
- Considerar entregas já atribuídas.
- Considerar prazos prometidos.
- Considerar custo da operação.

## Otimização

Implementar arquitetura de provedores de rotas.

Possíveis integrações:

- Google Maps Platform.
- Google Routes API.
- Route Optimization API.
- OpenStreetMap.
- OSRM ou alternativas compatíveis.
- Waze por link de navegação.

Não afirmar que existe trânsito em tempo real quando a API utilizada não fornece essa informação.

Permitir:

- Atribuição automática.
- Atribuição manual.
- Reatribuição.
- Cancelamento.
- Inclusão de paradas.
- Remoção de paradas.
- Recalcular rota.
- Agrupar entregas compatíveis.

A decisão automática deverá ser explicável e auditável.

---

# 12. APLICATIVO PWA DO MOTOBOY

Criar uma interface mobile-first.

Funcionalidades:

- Login.
- Ficar online/offline.
- Receber ofertas.
- Aceitar ou recusar corridas.
- Visualizar ganhos.
- Ver rota.
- Abrir navegação no Waze ou Google Maps.
- Confirmar retirada.
- Confirmar entrega.
- Registrar ocorrência.
- Comprovante por código ou foto.
- Histórico.
- Extrato financeiro.

Solicitar permissão para GPS e informar claramente quando a localização estiver sendo compartilhada.

Considerar as limitações de GPS em segundo plano de navegadores e PWA. Não prometer rastreamento contínuo quando o sistema operacional não permitir.

---

# 13. PAGAMENTOS — MODELO HÍBRIDO

Este módulo é uma das partes mais importantes do projeto.

A regra de negócio definida é:

**Cada loja deverá poder conectar a API PIX do próprio banco. O sistema também deverá permitir um modelo alternativo com gateway central e split de pagamentos.**

Não obrigar todas as lojas a utilizar um único intermediador.

## Modelo A — Pagamento direto à loja

Cada loja poderá configurar:

- Banco.
- API PIX.
- Credenciais.
- Conta de recebimento.
- Webhooks.
- Integração de cartão, caso seu adquirente ofereça API compatível.

O sistema deverá:

- Gerar PIX dinâmico.
- Gerar identificador exclusivo por cobrança.
- Utilizar txid.
- Consultar e confirmar pagamentos.
- Receber webhooks.
- Validar a origem dos eventos.
- Evitar confirmação duplicada.
- Registrar transações.
- Conciliar pagamentos.
- Processar cancelamentos e estornos quando suportados.

A confirmação do pagamento deverá ocorrer exclusivamente após validação no servidor.

## Modelo B — Gateway central com split

Permitir a conexão de um gateway central que aceite operação de marketplace e split.

O sistema deverá permitir:

- Cadastro de recebedores.
- Split por loja.
- Comissão da plataforma.
- Taxas do gateway.
- Histórico.
- Estornos.
- Reembolsos.
- Conciliação.
- Repasse.

Não presumir que qualquer gateway suporta split ou todos os métodos de pagamento.

## PIX próprio de cada loja

Criar uma interface chamada:

**Central de Recebimentos da Loja**

Cada loja poderá:

- Conectar seu banco.
- Configurar API PIX.
- Verificar conexão.
- Gerenciar credenciais.
- Consultar cobranças.
- Verificar pagamentos.
- Consultar histórico.
- Fazer conciliação.

Priorizar cobrança PIX dinâmica por API, com txid e webhook.

Se o banco não oferecer integração compatível, apresentar uma alternativa manual claramente identificada. Não fingir confirmação automática por leitura de QR estático.

## Cartões

Permitir:

- Cartão online.
- Cartão na entrega.
- Cartão presencial no PDV.
- Integração individual com adquirente da loja.
- Gateway central com split como alternativa.

Nunca armazenar número completo do cartão ou CVV.

Priorizar checkout hospedado ou tokenização segura do provedor.

## Dinheiro

Permitir pagamento em dinheiro na entrega e no estabelecimento.

Registrar:

- Valor devido.
- Valor recebido.
- Troco.
- Responsável pelo recebimento.
- Acerto com motoboy.
- Conciliação com a loja.

## Arquitetura de pagamentos

Criar interfaces independentes:

- PixProvider.
- CardAcquirerProvider.
- MarketplacePaymentProvider.
- CashPaymentService.

Cada banco ou adquirente deverá ter seu próprio adaptador.

As credenciais deverão ser armazenadas criptografadas, nunca expostas no frontend e nunca gravadas nos logs.

Não criar um gateway fictício dentro do DeliveryHub. A plataforma poderá orquestrar integrações, mas não se tornará automaticamente uma instituição financeira ou adquirente.

Antes de implementar fluxo em que a plataforma receba e redistribua dinheiro de terceiros, avaliar obrigações regulatórias e contratuais brasileiras com especialistas.

---

# 14. RASTREAMENTO DO PEDIDO

Cliente deverá acompanhar:

- Pedido confirmado.
- Preparação.
- Pedido pronto.
- Motoboy atribuído.
- Motoboy a caminho.
- Entrega concluída.

Quando permitido, exibir localização aproximada do motoboy.

Respeitar privacidade, permissões e retenção de dados de localização.

---

# 15. ADMINISTRAÇÃO CENTRAL

Criar painel geral da plataforma.

Funcionalidades:

- Dashboard.
- Lojas.
- Clientes.
- Motoboys.
- Pedidos.
- Entregas.
- Mapa.
- Pagamentos.
- Comissões.
- Planos.
- Assinaturas.
- Financeiro.
- Cupons.
- Avaliações.
- Suporte.
- Auditoria.
- Configurações globais.

O administrador deverá conseguir acompanhar o funcionamento geral sem quebrar o isolamento entre lojas.

---

# 16. BANCO DE DADOS POSTGRESQL + DRIZZLE

Criar schema organizado em módulos.

Entidades iniciais:

## Plataforma e multi-tenancy

- tenants
- stores
- store_settings
- users
- roles
- permissions
- user_roles
- subscriptions
- subscription_plans
- subscription_invoices
- platform_settings
- audit_logs

## Clientes

- customers
- customer_addresses
- customer_sessions
- favorites
- reviews

## Produtos

- categories
- store_categories
- products
- product_variants
- product_addons
- product_images
- product_recipes
- inventory
- inventory_movements

## Pedidos

- orders
- order_items
- order_item_addons
- order_status_history
- order_cancellations
- coupons
- coupon_redemptions

## Financeiro

- payments
- payment_transactions
- payment_events
- refunds
- financial_transactions
- accounts_payable
- accounts_receivable
- cash_registers
- cash_movements
- expenses
- reconciliation_items
- platform_commissions
- store_commissions

## Integrações de pagamentos

- store_payment_accounts
- payment_provider_connections
- payment_webhooks
- pix_charges
- card_payment_intents
- marketplace_recipients
- payment_splits

## Motoboys

- couriers
- courier_documents
- vehicles
- courier_availability
- courier_locations
- courier_earnings
- courier_payouts
- courier_incidents
- courier_cash_closings

## Entregas e rotas

- deliveries
- delivery_pricing_rules
- delivery_pricing_snapshots
- routes
- route_stops
- delivery_proofs
- weather_observations
- delivery_occurrences

## Cozinha e notificações

- kitchen_orders
- notifications
- notification_templates
- webhook_events
- integrations

Usar:

- UUIDs ou IDs adequados.
- Foreign keys.
- Índices.
- Constraints.
- Enums ou tabelas de domínio conforme necessidade.
- Decimal/numeric para valores monetários.
- Timestamps com timezone.
- Migrations versionadas.
- Transações PostgreSQL para operações financeiras e críticas.

Nunca usar float para armazenar dinheiro.

Criar relacionamentos consistentes e políticas de exclusão adequadas.

Não criar tabelas sem finalidade funcional.

---

# 17. SEGURANÇA

Implementar:

- Senhas com hash seguro.
- Autenticação e autorização no servidor.
- Proteção contra CSRF quando aplicável.
- Validação de entrada com Zod.
- Proteção contra SQL injection.
- Rate limiting.
- Controle de sessão.
- Logs de auditoria.
- Criptografia de credenciais.
- Verificação de webhooks.
- Idempotência.
- Controle de acesso multi-tenant.
- Política de retenção de dados.
- Proteção de uploads.
- LGPD.

Nenhuma informação sensível deve ser enviada desnecessariamente ao navegador.

---

# 18. ORGANIZAÇÃO DO PROJETO

Estrutura inicial sugerida:

deliveryhub/
├── drizzle/
│   ├── migrations/
│   └── meta/
├── public/
│   ├── icons/
│   ├── images/
│   └── uploads/
├── src/
│   ├── app/
│   │   ├── (auth)/
│   │   ├── (marketplace)/
│   │   ├── admin/
│   │   ├── loja/
│   │   ├── motoboy/
│   │   ├── api/
│   │   ├── layout.tsx
│   │   └── globals.css
│   ├── components/
│   │   ├── ui/
│   │   ├── layout/
│   │   ├── dashboard/
│   │   └── forms/
│   ├── db/
│   │   ├── index.ts
│   │   ├── schema/
│   │   └── relations.ts
│   ├── modules/
│   │   ├── auth/
│   │   ├── tenants/
│   │   ├── stores/
│   │   ├── marketplace/
│   │   ├── products/
│   │   ├── orders/
│   │   ├── pos/
│   │   ├── inventory/
│   │   ├── kitchen/
│   │   ├── couriers/
│   │   ├── deliveries/
│   │   ├── routing/
│   │   ├── payments/
│   │   ├── finance/
│   │   └── subscriptions/
│   ├── lib/
│   │   ├── auth/
│   │   ├── permissions/
│   │   ├── validation/
│   │   ├── security/
│   │   └── utils/
│   ├── services/
│   │   ├── payments/
│   │   ├── weather/
│   │   ├── routing/
│   │   ├── geocoding/
│   │   └── notifications/
│   └── types/
├── tests/
├── .env.example
├── .gitignore
├── drizzle.config.ts
├── next.config.ts
├── package.json
├── tsconfig.json
├── README.md
└── docker-compose.yml

A estrutura poderá evoluir, mas deverá preservar a separação de responsabilidades.

---

# 19. DESENVOLVIMENTO POR FASES

Não tentar implementar o projeto inteiro em uma única etapa.

Desenvolver com entregas incrementais.

## Fase 1 — Fundação

- Criar projeto Next.js.
- Configurar TypeScript.
- Configurar PostgreSQL.
- Configurar Drizzle.
- Criar migrations.
- Criar autenticação.
- Criar usuários.
- Criar tenants.
- Criar permissões.
- Criar layout principal.
- Criar dashboard inicial.
- Criar auditoria.

## Fase 2 — Lojas e marketplace

- Cadastro de lojas.
- Aprovação.
- Configurações.
- Produtos.
- Categorias.
- Clientes.
- Endereços.
- Cardápio.
- Carrinho.

## Fase 3 — Pedidos e cozinha (implementada)

- Checkout multi-loja com endereço do cliente.
- Criação atômica de um pedido independente por loja, com preços e disponibilidade revalidados no servidor.
- Status, histórico, cancelamento autorizado com motivo e notificações internas.
- KDS em `/loja/pedidos`; notificações da loja em `/loja/notificacoes`; acompanhamento do cliente em `/marketplace/pedidos`.
- O pagamento não é processado ou marcado como pago; operações de retirada e entrega ficam para a Fase 5.

## Fase 4 — PDV e ERP (entregue)

- PDV e vendas em dinheiro para atendimento presencial, retirada e delivery.
- Caixa, estoque/movimentações, funcionários com funções existentes, contas a pagar/receber e relatórios operacionais.
- Vendas enviadas à cozinha/KDS; cancelamento de vendas do PDV registra estorno do dinheiro e restaura estoque.

## Fase 5 — Motoboys (implementada)

- Cadastro, revisão de referências documentais, disponibilidade e PWA instalável.
- Despacho e aceite/recusa de corridas; etapas de coleta, trânsito e conclusão integradas ao KDS e ao histórico do cliente.
- Ganhos manuais por corrida e comprovante com nome do recebedor e código de confirmação.

## Fase 6 — Logística (implementada)

- Coordenadas da loja com entrada manual ou geocodificação pelo endereço via Nominatim/OpenStreetMap.
- Zonas de entrega por prefixos de CEP, distância máxima e tarifação fixa/por quilômetro.
- Ajuste percentual por clima e consulta climática via Open-Meteo.
- Otimização aproximada de rota pelo vizinho mais próximo e links de mapa OpenStreetMap.
- Distribuição automática em rodízio entre motoboys disponíveis, usando o ganho padrão configurado pela loja.

Sem chave externa configurada, a aplicação usa provedores públicos gratuitos. Requer internet e pode estar sujeita a limites de uso. Coordenadas e distâncias são estimativas; não há rastreamento GPS em tempo real.

## Fase 7 — Pagamentos (implementada parcialmente)

- Configuração por loja para PIX direto, conciliação manual ou operação sem pagamento configurado.
- Intenções de pagamento persistidas para pedidos do marketplace e vendas em dinheiro do PDV.
- Conciliação manual de pagamento pago, falho, estornado ou cancelado com auditoria.
- Webhook genérico com assinatura HMAC-SHA256, idempotência por evento e validação de valor.
- Integração de dinheiro já registrada no caixa e incluída no fluxo de conciliação.

Não implementados sem credenciais reais: cartão por adquirente, gateway central, split automático e integração bancária em tempo real. `PAYMENT_WEBHOOK_SECRET` deve ser configurado com um segredo de pelo menos 32 caracteres em produção.

## Fase 8 — Assinaturas e monetização (implementada)

- Cadastro de planos com mensalidade, comissão percentual e período de teste.
- Assinatura ativa por conta/tenant com status, período atual e suspensão/cancelamento.
- Geração de mensalidades e cálculo real de comissão sobre transações pagas do período.
- Cobranças mensais, manuais e de comissão com vencimento e referência externa.
- Baixa manual, marcação de inadimplência e cancelamento de cobranças.
- Relatório administrativo com totais pendentes e inadimplentes.

Não há cobrança automática em gateway bancário. Pagamentos da plataforma exigem conciliação manual ou integração externa futura; a comissão usa snapshots percentuais e não altera cobranças já calculadas.

## Fase 9 — Testes e produção

- Testes automatizados.
- Testes de segurança.
- Testes multi-tenant.
- Testes financeiros.
- Testes de carga.
- Documentação.
- Deploy.

Resultados consolidados em [FASE-9-RESULTADOS.md](./FASE-9-RESULTADOS.md).

---

# 20. REGRAS OBRIGATÓRIAS DE DESENVOLVIMENTO

1. Não criar funcionalidades falsas.
2. Não utilizar dados estáticos como substitutos do banco.
3. Não criar botões sem ação real.
4. Não simular pagamento confirmado.
5. Não simular localização real.
6. Não simular integração bancária.
7. Não inventar APIs ou métodos de bibliotecas.
8. Não colocar credenciais no frontend.
9. Não ignorar isolamento multi-tenant.
10. Não utilizar float para dinheiro.
11. Não deixar operações financeiras sem transação e idempotência.
12. Não misturar pedidos de lojas diferentes.
13. Não modificar corridas já aceitas quando regras tarifárias mudarem.
14. Não implementar funcionalidades futuras como se estivessem prontas.
15. Não entregar código incompleto sem informar o que falta.
16. Não quebrar funcionalidades existentes ao implementar módulos novos.
17. Não substituir componentes funcionais por telas demonstrativas.
18. Não afirmar que testes passaram sem executá-los.
19. Documentar integrações externas e suas limitações.
20. Manter o código compatível com as versões reais instaladas.

Toda funcionalidade deve possuir validação, tratamento de erro e persistência adequada.

---

# 21. ENTREGA INCREMENTAL

A Fase 1 (fundação) foi a primeira entrega. O desenvolvimento continua por fases: cada fase deve ser implementada, testada, documentada e aprovada antes de iniciar a próxima.

Para cada entrega, registre arquitetura e decisões que mudem o modelo, atualize as migrations e a documentação, e forneça os comandos necessários para instalar, configurar, migrar, testar e executar.

## OBJETIVO FINAL

Construir uma plataforma SaaS de delivery multiloja, com marketplace, PDV, ERP, pagamentos independentes por loja, logística inteligente e gestão profissional de motoboys.

O princípio comercial é:

**A loja controla seus recebimentos. O DeliveryHub controla a operação. O motoboy recebe uma remuneração transparente. A plataforma monetiza por mensalidade e comissão baixa.**

Priorize segurança, clareza, escalabilidade, experiência profissional e funcionalidades realmente operacionais.