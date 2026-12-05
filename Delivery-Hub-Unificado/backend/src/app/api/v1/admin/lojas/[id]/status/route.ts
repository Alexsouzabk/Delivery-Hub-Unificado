import { z } from "zod";
import { contextoAdmin, lerCorpo, responder } from "@/modules/admin/http";
import { statusLojaSchema } from "@/modules/admin/schemas";
import { alterarStatusLoja } from "@/modules/admin/service";
import { getRequestMeta } from "@/modules/audit/request";

export const PATCH = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  responder(async () => {
    const ctx = await contextoAdmin();
    const id = z.uuid("Loja inválida").parse((await params).id);
    const { status } = await lerCorpo(request, statusLojaSchema);
    return alterarStatusLoja(ctx, id, status, await getRequestMeta());
  });
