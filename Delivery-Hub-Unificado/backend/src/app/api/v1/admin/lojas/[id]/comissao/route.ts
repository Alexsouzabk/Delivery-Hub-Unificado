import { z } from "zod";
import { contextoAdmin, lerCorpo, responder } from "@/modules/admin/http";
import { comissaoLojaSchema } from "@/modules/admin/schemas";
import { atualizarComissaoLoja } from "@/modules/admin/service";
import { getRequestMeta } from "@/modules/audit/request";

export const PATCH = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  responder(async () => {
    const ctx = await contextoAdmin();
    const id = z.uuid("Loja inválida").parse((await params).id);
    const { comissaoPercentual } = await lerCorpo(request, comissaoLojaSchema);
    return atualizarComissaoLoja(ctx, id, comissaoPercentual, await getRequestMeta());
  });
