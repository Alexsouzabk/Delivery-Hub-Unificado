import { contextoCliente, lerCorpo, responder } from "@/lib/http";
import * as cliente from "@/modules/rest/cliente";

export const POST = (request: Request) => responder(async () => {
  await contextoCliente();
  return cliente.validarCupom(await lerCorpo(request, cliente.validarCupomSchema));
});
