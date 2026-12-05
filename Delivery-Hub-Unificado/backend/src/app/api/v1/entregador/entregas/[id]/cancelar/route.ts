import { contextoEntregador, lerCorpo, responder, uuidSchema } from "@/lib/http";
import { getRequestMeta } from "@/modules/audit/request";
import * as entregador from "@/modules/rest/entregador";

type Ctx = { params: Promise<{ id: string }> };
export const POST = (request: Request, { params }: Ctx) => responder(async () => {
  const ctx = await contextoEntregador();
  const id = uuidSchema((await params).id);
  await lerCorpo(request, entregador.cancelamentoSchema);
  return entregador.cancelar(ctx, id, await getRequestMeta());
});
