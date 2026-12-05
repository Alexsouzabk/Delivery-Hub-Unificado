import { contextoLojista, lerCorpo, responder } from "@/lib/http";
import { getRequestMeta } from "@/modules/audit/request";
import * as lojista from "@/modules/rest/lojista";

export const PATCH = (request: Request) => responder(async () => {
  const ctx = await contextoLojista();
  return lojista.alterarStatusLoja(ctx, await lerCorpo(request, lojista.statusLojaSchema), await getRequestMeta());
});
