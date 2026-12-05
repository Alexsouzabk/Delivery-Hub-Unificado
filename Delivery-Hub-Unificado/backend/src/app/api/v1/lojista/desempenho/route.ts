import { contextoLojista, responder } from "@/lib/http";
import * as lojista from "@/modules/rest/lojista";

export const GET = (request: Request) => responder(async () => {
  const ctx = await contextoLojista();
  return lojista.desempenho(ctx, new URL(request.url).searchParams.get("periodo") ?? "30d");
});
