import { responder } from "@/lib/http";
import * as cliente from "@/modules/rest/cliente";

export const GET = (_: Request, { params }: { params: Promise<{ cep: string }> }) => responder(async () => cliente.buscarCep((await params).cep));
