import { contextoAdmin, responder } from "@/modules/admin/http";
import { metricas } from "@/modules/admin/service";

export const GET = () => responder(async () => metricas(await contextoAdmin()));
