import { contextoLojista, lerCorpo, responder, uuidSchema } from "@/lib/http";
import { getRequestMeta } from "@/modules/audit/request";
import * as lojista from "@/modules/rest/lojista";

type Ctx = { params: Promise<{ id: string }> };
export const PATCH = (request: Request, { params }: Ctx) => responder(async () => {
  const ctx = await contextoLojista();
  const id = uuidSchema((await params).id);
  return lojista.alterarStatusPedido(ctx, id, await lerCorpo(request, lojista.statusPedidoSchema), await getRequestMeta());
});
