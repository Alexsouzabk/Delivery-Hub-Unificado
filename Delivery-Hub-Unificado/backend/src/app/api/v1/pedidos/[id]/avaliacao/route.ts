import { contextoCliente, lerCorpo, responder, uuidSchema } from "@/lib/http";
import { getRequestMeta } from "@/modules/audit/request";
import * as cliente from "@/modules/rest/cliente";

type Ctx = { params: Promise<{ id: string }> };
export const POST = (request: Request, { params }: Ctx) => responder(async () => {
  const ctx = await contextoCliente();
  return cliente.avaliarPedido(ctx, uuidSchema((await params).id), await lerCorpo(request, cliente.avaliacaoSchema));
}, 201);
