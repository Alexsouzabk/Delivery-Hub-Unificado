import { contextoEntregador, lerCorpo, responder } from "@/lib/http";
import { getRequestMeta } from "@/modules/audit/request";
import * as entregador from "@/modules/rest/entregador";

export const PATCH = (request: Request) => responder(async () => {
  const ctx = await contextoEntregador();
  const { status } = await lerCorpo(request, entregador.statusSchema);
  return entregador.alterarStatus(ctx, status, await getRequestMeta());
});
