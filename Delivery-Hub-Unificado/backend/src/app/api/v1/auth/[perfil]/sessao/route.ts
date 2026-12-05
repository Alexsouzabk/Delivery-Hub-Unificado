import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { loadAuthContext } from "@/modules/auth/context";
import { SESSION_COOKIE, validateSession } from "@/modules/auth/session";
import { CUSTOMER_SESSION_COOKIE, validateCustomerSession } from "@/modules/customers/session";

const perfilSchema = z.enum(["cliente", "lojista", "entregador", "admin"]);

function perfilPermitido(perfil: z.infer<typeof perfilSchema>, ctx: Awaited<ReturnType<typeof loadAuthContext>>) {
  if (!ctx) return false;
  if (perfil === "admin") return ctx.scope === "platform";
  if (perfil === "lojista") return ctx.scope === "tenant" && ctx.roles.some((role) => role.startsWith("store_"));
  if (perfil === "entregador") return ctx.roles.some((role) => role === "courier_own" || role === "courier_third_party");
  return false;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ perfil: string }> }) {
  const parsedPerfil = perfilSchema.safeParse((await params).perfil);
  if (!parsedPerfil.success) return NextResponse.json({ mensagem: "Perfil inválido." }, { status: 404 });
  const perfil = parsedPerfil.data;

  if (perfil === "cliente") {
    const token = request.cookies.get(CUSTOMER_SESSION_COOKIE)?.value;
    const customer = token ? await validateCustomerSession(token) : null;
    return NextResponse.json({ autenticado: !!customer });
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? await validateSession(token) : null;
  const ctx = session ? await loadAuthContext(session.user) : null;
  return NextResponse.json({ autenticado: perfilPermitido(perfil, ctx) });
}
