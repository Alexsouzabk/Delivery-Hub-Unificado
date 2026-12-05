import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { SESSION_COOKIE, revokeSession } from "@/modules/auth/session";
import { CUSTOMER_SESSION_COOKIE, revokeCustomerSession } from "@/modules/customers/session";

const bodySchema = z.object({ perfil: z.enum(["cliente", "lojista", "entregador", "admin"]) });

export async function POST(request: NextRequest) {
  let corpo: unknown;
  try {
    corpo = await request.json();
  } catch {
    return NextResponse.json({ mensagem: "JSON inválido." }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(corpo);
  if (!parsed.success) return NextResponse.json({ mensagem: "Perfil inválido." }, { status: 422 });

  const customer = parsed.data.perfil === "cliente";
  const cookie = customer ? CUSTOMER_SESSION_COOKIE : SESSION_COOKIE;
  const token = request.cookies.get(cookie)?.value;
  if (token) {
    if (customer) await revokeCustomerSession(token);
    else await revokeSession(token);
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(cookie, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}
