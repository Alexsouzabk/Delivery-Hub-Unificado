import { contextoCliente, lerCorpo, responder, uuidSchema } from "@/lib/http";
import { getRequestMeta } from "@/modules/audit/request";
import * as cliente from "@/modules/rest/cliente";

type Ctx = { params: Promise<{ id: string }> };
export const GET = (_: Request, { params }: Ctx) => responder(async () => cliente.acompanhamento(await contextoCliente(), uuidSchema((await params).id)));
