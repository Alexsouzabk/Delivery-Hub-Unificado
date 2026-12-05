# DeliveryHub + Brisa Delivery

- `backend/`: API Next.js, PostgreSQL, Drizzle e Redis; não contém mais páginas ou componentes de interface.
- `frontend/`: interface Brisa Delivery (Vite/React).

## Executar localmente

Configure o backend conforme `backend/README.md` e inicie PostgreSQL/Redis e o backend:

```powershell
Set-Location D:\DeliveryHub-Unificado\backend
pnpm install
pnpm dev
```

Em outro terminal, inicie o frontend:

```powershell
Set-Location D:\DeliveryHub-Unificado\frontend
pnpm install
pnpm dev
```

O frontend usa `/api/v1` por padrão. O Vite encaminha `/api` para `http://localhost:3000`; em produção, configure o reverse proxy do mesmo domínio para encaminhar `/api` ao backend. Não configure um domínio de API separado: a sessão usa cookies `HttpOnly`, não tokens Bearer expostos ao JavaScript.

## Estado real da integração

Implementados no backend:

- `GET /api/health`
- `POST /api/payments/webhook`
- `POST /api/v1/auth/{cliente|lojista|entregador|admin}/login`
- `GET /api/v1/auth/{cliente|lojista|entregador|admin}/sessao`
- `POST /api/v1/auth/logout`

Os logins internos reutilizam rate limit, auditoria, validação de papéis e sessões existentes; o login de cliente usa sua sessão própria. Os cookies são `HttpOnly`, `SameSite=Lax` e `Secure` em produção.

**A API de negócio ainda não está completa.** O frontend também chama recursos de perfil, catálogo, endereços, pedidos, entregas, produtos, categorias, cupons, avaliações, financeiro, administração e repasses. Essas rotas não existiam no backend anterior e ainda precisam de handlers REST ligados aos serviços/módulos de negócio. Até essa migração, tais operações responderão 404; não há dados de demonstração nem endpoints simulados.

As telas antigas do Next.js foram removidas conforme solicitado. A descrição de funcionalidades e regras em `backend/README.md` continua servindo como referência do domínio, não como indicação de páginas web ainda disponíveis.

Arquivos de ambiente são locais e não devem ser copiados para documentação ou commits. Configure o backend conforme o exemplo local do projeto.
