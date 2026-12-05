import { contextoEntregador, responder } from "@/lib/http";
import * as entregador from "@/modules/rest/entregador";

export const GET = () => responder(async () => entregador.disponiveis(await contextoEntregador()));
