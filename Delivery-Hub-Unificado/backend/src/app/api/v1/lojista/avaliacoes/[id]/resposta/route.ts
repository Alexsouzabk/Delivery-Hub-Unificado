import { contextoLojista, lerCorpo, responder, uuidSchema } from "@/lib/http";
import * as lojista from "@/modules/rest/lojista";

type Ctx = { params: Promise<{ id: string }> };
export const POST = (request: Request, { params }: Ctx) => responder(async () => {
  const ctx = await contextoLojista();
  const id = uuidSchema((await params).id);
  const { resposta } = await lerCorpo(request, lojista.respostaSchema);
  return lojista.responderAvaliacao(ctx, id, resposta);
});
