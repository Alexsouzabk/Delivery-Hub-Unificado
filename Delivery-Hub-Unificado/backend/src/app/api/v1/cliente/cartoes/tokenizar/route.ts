import { contextoCliente, lerCorpo, responder, uuidSchema } from "@/lib/http";
import { getRequestMeta } from "@/modules/audit/request";
import * as cliente from "@/modules/rest/cliente";

export const POST = () => responder(async () => { await contextoCliente(); return cliente.cartaoIndisponivel(); });
