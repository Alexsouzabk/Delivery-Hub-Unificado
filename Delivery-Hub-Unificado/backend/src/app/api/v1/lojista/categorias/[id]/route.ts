import { contextoLojista, responder, uuidSchema } from "@/lib/http";
import { getRequestMeta } from "@/modules/audit/request";
import * as lojista from "@/modules/rest/lojista";

type Ctx = { params: Promise<{ id: string }> };
export const PUT = () => responder(async () => { await contextoLojista(); return lojista.categoriaGlobal(); });

export const DELETE = (_: Request, { params }: Ctx) => responder(async () => {
  const ctx = await contextoLojista();
  return lojista.desabilitarCategoria(ctx, uuidSchema((await params).id), await getRequestMeta());
});
