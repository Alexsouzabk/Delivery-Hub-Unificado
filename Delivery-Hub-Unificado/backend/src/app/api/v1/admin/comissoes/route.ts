import { contextoAdmin, lerCorpo, responder } from "@/modules/admin/http";
import { configComissoesSchema } from "@/modules/admin/schemas";
import { obterComissoes, salvarComissoes } from "@/modules/admin/service";
import { getRequestMeta } from "@/modules/audit/request";

export const GET = () => responder(async () => obterComissoes(await contextoAdmin()));

export const PUT = (request: Request) =>
  responder(async () => {
    const ctx = await contextoAdmin();
    return salvarComissoes(ctx, await lerCorpo(request, configComissoesSchema), await getRequestMeta());
  });
