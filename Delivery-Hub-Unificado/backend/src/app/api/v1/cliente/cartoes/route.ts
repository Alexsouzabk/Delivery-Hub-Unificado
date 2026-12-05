import { contextoCliente, responder } from "@/lib/http";
import * as cliente from "@/modules/rest/cliente";

export const GET = () => responder(async () => { await contextoCliente(); return cliente.listarCartoes(); });

export const POST = () => responder(async () => { await contextoCliente(); return cliente.cartaoIndisponivel(); });
