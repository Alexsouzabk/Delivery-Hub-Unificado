import { contextoCliente, lerCorpo, responder, uuidSchema } from "@/lib/http";
import { getRequestMeta } from "@/modules/audit/request";
import * as cliente from "@/modules/rest/cliente";

export const GET = (_: Request, { params }: { params: Promise<{ cep: string }> }) => responder(async () => cliente.buscarCep((await params).cep));
