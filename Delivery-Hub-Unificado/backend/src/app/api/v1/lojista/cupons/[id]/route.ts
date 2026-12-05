import { contextoLojista, responder, uuidSchema } from "@/lib/http";
import * as lojista from "@/modules/rest/lojista";

type Ctx = { params: Promise<{ id: string }> };
export const PATCH = (request: Request, { params }: Ctx) => responder(async () => {
  const ctx = await contextoLojista();
  const id = uuidSchema((await params).id);
  return lojista.atualizarCupom(ctx, id, await request.json().catch(() => ({})));
});

export const DELETE = (_: Request, { params }: Ctx) => responder(async () => {
  const ctx = await contextoLojista();
  return lojista.excluirCupom(ctx, uuidSchema((await params).id));
});
