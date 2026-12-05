import { contextoLojista, lerCorpo, responder } from "@/lib/http";
import { getRequestMeta } from "@/modules/audit/request";
import * as lojista from "@/modules/rest/lojista";

export const GET = () => responder(async () => lojista.listarProdutos(await contextoLojista()));

export const POST = (request: Request) => responder(async () => {
  const ctx = await contextoLojista();
  return lojista.criarProduto(ctx, await lerCorpo(request, lojista.produtoSchema), await getRequestMeta());
}, 201);
