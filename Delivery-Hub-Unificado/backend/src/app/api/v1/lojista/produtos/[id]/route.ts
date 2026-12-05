import { contextoLojista, responder, uuidSchema } from "@/lib/http";
import { getRequestMeta } from "@/modules/audit/request";
import * as lojista from "@/modules/rest/lojista";

type Ctx = { params: Promise<{ id: string }> };
export const PATCH = (request: Request, { params }: Ctx) => responder(async () => {
  const ctx = await contextoLojista();
  const id = uuidSchema((await params).id);
  return lojista.atualizarProduto(ctx, id, await request.json().catch(() => ({})), await getRequestMeta());
});

export const DELETE = (_: Request, { params }: Ctx) => responder(async () => {
  const ctx = await contextoLojista();
  return lojista.excluirProduto(ctx, uuidSchema((await params).id), await getRequestMeta());
});
