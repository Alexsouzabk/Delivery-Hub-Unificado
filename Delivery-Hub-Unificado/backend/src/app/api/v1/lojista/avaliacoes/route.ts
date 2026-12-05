import { contextoLojista, responder } from "@/lib/http";
import * as lojista from "@/modules/rest/lojista";

export const GET = () => responder(async () => lojista.listarAvaliacoes(await contextoLojista()));
