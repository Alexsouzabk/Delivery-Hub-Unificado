import "server-only";

export type StatusPedidoApi = "pendente" | "confirmado" | "preparando" | "pronto" | "saiu_entrega" | "entregue" | "cancelado";

const statusPedido: Record<string, StatusPedidoApi> = {
  received: "pendente",
  confirmed: "confirmado",
  preparing: "preparando",
  ready: "pronto",
  awaiting_courier: "pronto",
  picked_up: "saiu_entrega",
  in_transit: "saiu_entrega",
  delivered: "entregue",
  cancelled: "cancelado",
};

export const paraStatusPedido = (status: string): StatusPedidoApi => statusPedido[status] ?? "pendente";

export const paraStatusPagamento = (status: string) =>
  status === "paid" ? "pago" : status === "failed" || status === "refunded" ? "falhou" : "pendente";

export const numero = (valor: string | number | null | undefined) => (valor == null ? 0 : Number(valor));

export const dinheiro = (valor: number) => (Math.round(valor * 100) / 100).toFixed(2);

export type EnderecoSnapshot = {
  label?: string; postalCode?: string; street?: string; number?: string; complement?: string | null;
  neighborhood?: string; city?: string; state?: string; reference?: string | null;
};

export function enderecoTexto(e: EnderecoSnapshot | null | undefined) {
  if (!e) return "";
  const linha = [e.street, e.number].filter(Boolean).join(", ");
  return [linha, e.complement, e.neighborhood, [e.city, e.state].filter(Boolean).join("/")].filter(Boolean).join(" - ");
}
