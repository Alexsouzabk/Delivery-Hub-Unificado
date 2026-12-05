import { contextoLojista, lerCorpo, responder } from "@/lib/http";
import * as lojista from "@/modules/rest/lojista";

export const GET = () => responder(async () => lojista.listarCupons(await contextoLojista()));

export const POST = (request: Request) => responder(async () => {
  const ctx = await contextoLojista();
  return lojista.criarCupom(ctx, await lerCorpo(request, lojista.cupomSchema));
}, 201);
