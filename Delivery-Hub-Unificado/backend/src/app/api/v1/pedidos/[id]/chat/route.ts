import { contextoCliente, lerCorpo, responder, uuidSchema } from "@/lib/http";
import { getRequestMeta } from "@/modules/audit/request";
import * as cliente from "@/modules/rest/cliente";

type Ctx = { params: Promise<{ id: string }> };
export const GET = (_: Request, { params }: Ctx) => responder(async () => cliente.mensagensChat(await contextoCliente(), uuidSchema((await params).id)));

export const POST = (request: Request, { params }: Ctx) => responder(async () => {
  const ctx = await contextoCliente();
  const { texto } = await lerCorpo(request, cliente.mensagemSchema);
  return cliente.enviarMensagem(ctx, uuidSchema((await params).id), texto);
}, 201);
