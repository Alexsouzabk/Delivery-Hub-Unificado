import { contextoCliente, responder } from "@/lib/http";
import * as cliente from "@/modules/rest/cliente";

export const GET = () => responder(async () => cliente.meusPedidos(await contextoCliente()));
