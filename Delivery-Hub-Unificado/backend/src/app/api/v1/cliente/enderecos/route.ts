import { contextoCliente, lerCorpo, responder, uuidSchema } from "@/lib/http";
import { getRequestMeta } from "@/modules/audit/request";
import * as cliente from "@/modules/rest/cliente";

export const GET = () => responder(async () => cliente.listarEnderecos(await contextoCliente()));

export const POST = (request: Request) => responder(async () => {
  const ctx = await contextoCliente();
  return cliente.salvarEndereco(ctx, await lerCorpo(request, cliente.enderecoSchema), await getRequestMeta());
}, 201);
