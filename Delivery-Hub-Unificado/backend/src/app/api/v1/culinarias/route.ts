import { responder } from "@/lib/http";
import * as cliente from "@/modules/rest/cliente";

export const GET = () => responder(() => cliente.culinarias());
