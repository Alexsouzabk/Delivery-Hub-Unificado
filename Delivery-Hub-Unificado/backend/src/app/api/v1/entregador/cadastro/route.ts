import { responder } from "@/lib/http";
import * as entregador from "@/modules/rest/entregador";

export const POST = () => responder(async () => entregador.cadastroIndisponivel());
