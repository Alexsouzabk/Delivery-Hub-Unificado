import { contextoAdmin, responder } from "@/modules/admin/http";
import { repasses } from "@/modules/admin/service";

export const GET = () => responder(async () => repasses(await contextoAdmin()));
