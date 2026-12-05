import { contextoLojista, lerCorpo, responder } from "@/lib/http";
import { getRequestMeta } from "@/modules/audit/request";
import * as lojista from "@/modules/rest/lojista";

export const GET = () => responder(async () => lojista.listarCategorias(await contextoLojista()));

export const POST = (request: Request) => responder(async () => {
  const ctx = await contextoLojista();
  const { nome } = await lerCorpo(request, lojista.categoriaSchema);
  return lojista.habilitarCategoria(ctx, nome, await getRequestMeta());
}, 201);
