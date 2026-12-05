// Catálogo de permissões e papéis de sistema. Fonte única para seed, tipos e verificações.
// Nas próximas fases, cada módulo acrescenta suas permissões aqui (e o seed as sincroniza).

export const PERMISSIONS = {
  "dashboard:view": "Ver o painel inicial",
  "tenants:read": "Listar e ver contas (tenants)",
  "tenants:create": "Criar contas (tenants) e suas lojas",
  "stores:read": "Ver lojas",
  "stores:update": "Alterar dados da loja",
  "stores:approve": "Aprovar ou suspender lojas",
  "store_settings:read": "Ver configurações da loja",
  "store_settings:update": "Alterar configurações da loja",
  "categories:read": "Ver categorias",
  "categories:manage": "Gerenciar categorias da loja",
  "products:read": "Ver produtos",
  "products:manage": "Gerenciar produtos do cardápio",
  "orders:read": "Ver pedidos da loja",
  "orders:update": "Atualizar status dos pedidos",
  "notifications:read": "Ver notificações da loja",
  "pos:read": "Consultar o PDV",
  "pos:operate": "Registrar vendas em dinheiro no PDV",
  "pos:cancel": "Cancelar vendas do PDV e devolver dinheiro",
  "cash:manage": "Abrir, movimentar e fechar o caixa",
  "inventory:manage": "Consultar e movimentar estoque",
  "finance:manage": "Gerenciar contas a pagar e receber",
  "employees:manage": "Gerenciar acessos de funcionários",
  "reports:read": "Consultar relatórios operacionais",
  "couriers:manage": "Cadastrar motoboys, revisar documentos e despachar corridas",
  "courier:read": "Consultar corridas e ganhos próprios",
  "courier:availability": "Alterar disponibilidade como motoboy",
  "courier:deliver": "Aceitar corridas e registrar etapas da entrega",
  "users:read": "Ver usuários",
  "users:manage": "Gerenciar usuários e papéis",
  "audit:read": "Consultar auditoria",
  "subscriptions:manage": "Gerenciar planos, assinaturas e cobranças da plataforma",
} as const;

export type Permission = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];

export type RoleScope = "platform" | "store" | "independent";

export interface RoleDefinition {
  key: string;
  name: string;
  scope: RoleScope;
  permissions: readonly Permission[];
}

const storeStaffBase = ["dashboard:view"] as const satisfies readonly Permission[];

export const SYSTEM_ROLES: readonly RoleDefinition[] = [
  { key: "platform_admin", name: "Administrador da plataforma", scope: "platform", permissions: ALL_PERMISSIONS },
  {
    key: "platform_support",
    name: "Suporte da plataforma",
    scope: "platform",
    permissions: ["dashboard:view", "tenants:read", "stores:read", "users:read"],
  },
  {
    key: "store_owner",
    name: "Proprietário da loja",
    scope: "store",
    permissions: [
      "dashboard:view", "stores:read", "stores:update", "store_settings:read", "store_settings:update",
      "categories:read", "categories:manage", "products:read", "products:manage",
      "orders:read", "orders:update", "notifications:read",
      "pos:read", "pos:operate", "pos:cancel", "cash:manage", "inventory:manage",
      "finance:manage", "employees:manage", "reports:read",
      "couriers:manage",
      "users:read", "users:manage", "audit:read",
    ],
  },
  {
    key: "store_manager", name: "Gerente", scope: "store",
    permissions: [
      "dashboard:view", "stores:read", "store_settings:read", "categories:read", "categories:manage",
      "products:read", "products:manage", "orders:read", "orders:update", "notifications:read",
      "pos:read", "pos:operate", "pos:cancel", "cash:manage", "inventory:manage",
      "finance:manage", "employees:manage", "reports:read", "users:read",
      "couriers:manage",
    ],
  },
  { key: "store_cashier", name: "Caixa", scope: "store", permissions: ["dashboard:view", "orders:read", "orders:update", "notifications:read", "pos:read", "pos:operate", "pos:cancel", "cash:manage"] },
  { key: "store_attendant", name: "Atendente", scope: "store", permissions: ["dashboard:view", "orders:read", "notifications:read", "pos:read", "pos:operate"] },
  { key: "store_kitchen", name: "Cozinha", scope: "store", permissions: ["dashboard:view", "orders:read", "orders:update", "notifications:read"] },
  { key: "store_stockkeeper", name: "Estoquista", scope: "store", permissions: [...storeStaffBase, "inventory:manage"] },
  { key: "store_finance", name: "Financeiro", scope: "store", permissions: [...storeStaffBase, "finance:manage", "cash:manage", "reports:read"] },
  // Motoboy próprio da loja: vinculado à loja, mas sem acesso ao painel da loja (usa o PWA, Fase 5).
  { key: "courier_own", name: "Motoboy próprio", scope: "store", permissions: ["courier:read", "courier:availability", "courier:deliver"] },
  { key: "courier_third_party", name: "Motoboy terceirizado", scope: "independent", permissions: ["courier:read", "courier:availability", "courier:deliver"] },
  { key: "customer", name: "Cliente", scope: "independent", permissions: [] },
];
