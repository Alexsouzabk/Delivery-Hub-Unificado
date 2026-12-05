import { contextoCliente, lerCorpo, responder, uuidSchema } from "@/lib/http";
import { getRequestMeta } from "@/modules/audit/request";
import * as cliente from "@/modules/rest/cliente";

export const POST = (request: Request) => responder(async () => {
  const ctx = await contextoCliente();
  return cliente.criarPedido(ctx, await lerCorpo(request, cliente.pedidoSchema), await getRequestMeta());
}, 201);
