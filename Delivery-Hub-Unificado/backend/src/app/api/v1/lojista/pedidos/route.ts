import { contextoLojista, responder } from "@/lib/http";
import * as lojista from "@/modules/rest/lojista";

export const GET = (request: Request) => responder(async () => {
  const ctx = await contextoLojista();
  const url = new URL(request.url);
  return lojista.listarPedidos(ctx, url.searchParams.get("status") ?? "", url.searchParams.get("busca") ?? "");
});
