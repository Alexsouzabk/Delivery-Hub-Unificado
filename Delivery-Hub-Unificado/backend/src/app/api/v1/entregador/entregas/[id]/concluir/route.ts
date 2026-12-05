import { contextoEntregador, lerCorpo, responder, uuidSchema } from "@/lib/http";
import { getRequestMeta } from "@/modules/audit/request";
import * as entregador from "@/modules/rest/entregador";

type Ctx = { params: Promise<{ id: string }> };
export const POST = (request: Request, { params }: Ctx) => responder(async () => {
  const ctx = await contextoEntregador();
  const id = uuidSchema((await params).id);
  const { codigoConfirmacao, recebedor } = await lerCorpo(request, entregador.conclusaoSchema);
  return entregador.concluir(ctx, id, codigoConfirmacao, await getRequestMeta(), recebedor);
});
