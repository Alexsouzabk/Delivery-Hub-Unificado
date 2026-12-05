import { contextoLojista, lerCorpo, responder } from "@/lib/http";
import { getRequestMeta } from "@/modules/audit/request";
import * as lojista from "@/modules/rest/lojista";

export const GET = () => responder(async () => lojista.obterLoja(await contextoLojista()));

export const PUT = (request: Request) => responder(async () => {
  const ctx = await contextoLojista();
  return lojista.atualizarLoja(ctx, await lerCorpo(request, lojista.lojaSchema), await getRequestMeta());
});
