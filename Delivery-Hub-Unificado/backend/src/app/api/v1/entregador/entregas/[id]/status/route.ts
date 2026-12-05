import { contextoEntregador, lerCorpo, responder, uuidSchema } from "@/lib/http";
import { getRequestMeta } from "@/modules/audit/request";
import * as entregador from "@/modules/rest/entregador";

type Ctx = { params: Promise<{ id: string }> };
export const PATCH = (request: Request, { params }: Ctx) => responder(async () => {
  const ctx = await contextoEntregador();
  const id = uuidSchema((await params).id);
  const { status } = await lerCorpo(request, entregador.avancoSchema);
  return entregador.avancar(ctx, id, status, await getRequestMeta());
});
