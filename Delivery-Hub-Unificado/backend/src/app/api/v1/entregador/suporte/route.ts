import { contextoEntregador, lerCorpo, responder } from "@/lib/http";
import * as entregador from "@/modules/rest/entregador";

export const POST = (request: Request) => responder(async () => {
  const ctx = await contextoEntregador();
  return entregador.abrirSuporte(ctx, await lerCorpo(request, entregador.suporteSchema));
}, 201);
