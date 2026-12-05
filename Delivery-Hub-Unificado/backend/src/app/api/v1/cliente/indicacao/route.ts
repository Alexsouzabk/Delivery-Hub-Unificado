import { contextoCliente, responder } from "@/lib/http";
import * as cliente from "@/modules/rest/cliente";

export const GET = () => responder(async () => { await contextoCliente(); return cliente.indicacaoIndisponivel(); });
