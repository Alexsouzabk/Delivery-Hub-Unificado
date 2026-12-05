import { contextoEntregador, responder, uuidSchema } from "@/lib/http";
import { getRequestMeta } from "@/modules/audit/request";
import * as entregador from "@/modules/rest/entregador";

type Ctx = { params: Promise<{ id: string }> };
export const POST = (_: Request, { params }: Ctx) => responder(async () => {
  const ctx = await contextoEntregador();
  return entregador.aceitar(ctx, uuidSchema((await params).id), await getRequestMeta());
});
