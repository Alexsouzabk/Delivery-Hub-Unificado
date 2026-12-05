import { contextoAdmin, lerCorpo, responder } from "@/modules/admin/http";
import { novaLojaSchema } from "@/modules/admin/schemas";
import { criarLoja, listarLojas } from "@/modules/admin/service";
import { getRequestMeta } from "@/modules/audit/request";

export const GET = () => responder(async () => listarLojas(await contextoAdmin()));

export const POST = (request: Request) =>
  responder(async () => {
    const ctx = await contextoAdmin();
    return criarLoja(ctx, await lerCorpo(request, novaLojaSchema), await getRequestMeta());
  }, 201);
