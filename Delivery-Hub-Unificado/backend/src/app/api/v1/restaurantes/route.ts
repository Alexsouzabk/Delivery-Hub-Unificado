import { responder } from "@/lib/http";
import * as cliente from "@/modules/rest/cliente";

export const GET = (request: Request) => responder(async () => {
  const url = new URL(request.url);
  return cliente.listarRestaurantes(url.searchParams.get("busca") ?? "", url.searchParams.get("filtro") ?? "");
});
