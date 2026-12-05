import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/lib/env";
import { loginSchema } from "@/modules/auth/schemas";
import { loadAuthContext } from "@/modules/auth/context";
import { login } from "@/modules/auth/service";
import { SESSION_COOKIE, revokeSession, validateSession } from "@/modules/auth/session";
import { customerLoginSchema } from "@/modules/customers/schemas";
import { loginCustomer } from "@/modules/customers/service";
import { CUSTOMER_SESSION_COOKIE } from "@/modules/customers/session";
import { getRequestMeta } from "@/modules/audit/request";

type Perfil = "cliente" | "lojista" | "entregador" | "admin";

const perfilSchema = z.enum(["cliente", "lojista", "entregador", "admin"]);
const credenciaisFrontend = z.object({
  login: z.string().trim().min(1),
  senha: z.string().min(1),
});

function definirCookie(response: NextResponse, nome: string, token: string, expiresAt: Date) {
  response.cookies.set(nome, token, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

function perfilPermitido(perfil: Perfil, ctx: Awaited<ReturnType<typeof loadAuthContext>>) {
  if (!ctx) return false;
  if (perfil === "admin") return ctx.scope === "platform";
  if (perfil === "lojista") return ctx.scope === "tenant" && ctx.roles.some((role) => role.startsWith("store_"));
  if (perfil === "entregador") return ctx.roles.some((role) => role === "courier_own" || role === "courier_third_party");
  return false;
}

function erroValidacao(issues: { path: PropertyKey[]; message: string }[]) {
  const erros: Record<string, string> = {};
  for (const issue of issues) erros[String(issue.path[0])] ??= issue.message;
  return NextResponse.json({ mensagem: "Verifique os campos informados.", erros }, { status: 422 });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ perfil: string }> }) {
  const parsedPerfil = perfilSchema.safeParse((await params).perfil);
  if (!parsedPerfil.success) return NextResponse.json({ mensagem: "Perfil inválido." }, { status: 404 });
  const perfil = parsedPerfil.data;
  let corpo: unknown;
  try {
    corpo = await request.json();
  } catch {
    return NextResponse.json({ mensagem: "JSON inválido." }, { status: 400 });
  }

  if (perfil === "cliente") {
    const credenciais = credenciaisFrontend.safeParse(corpo);
    if (!credenciais.success) return erroValidacao(credenciais.error.issues);
    const validas = customerLoginSchema.safeParse({
      email: credenciais.data.login,
      password: credenciais.data.senha,
    });
    if (!validas.success) return erroValidacao(validas.error.issues);

    const result = await loginCustomer(validas.data, await getRequestMeta());
    if (!result.ok) {
      if (result.reason === "rate_limited") {
        return NextResponse.json({ mensagem: "Muitas tentativas. Aguarde um momento." }, { status: 429 });
      }
      if (result.reason === "unavailable") {
        return NextResponse.json({ mensagem: "Serviço temporariamente indisponível." }, { status: 503 });
      }
      return NextResponse.json({ mensagem: "E-mail ou senha incorretos." }, { status: 401 });
    }

    const response = NextResponse.json({ autenticado: true });
    definirCookie(response, CUSTOMER_SESSION_COOKIE, result.token, result.expiresAt);
    return response;
  }

  const credenciais = credenciaisFrontend.safeParse(corpo);
  if (!credenciais.success) return erroValidacao(credenciais.error.issues);
  const validas = loginSchema.safeParse({
    email: credenciais.data.login,
    password: credenciais.data.senha,
  });
  if (!validas.success) return erroValidacao(validas.error.issues);

  const result = await login(validas.data, await getRequestMeta());
  if (!result.ok) {
    if (result.reason === "rate_limited") {
      return NextResponse.json({ mensagem: "Muitas tentativas. Aguarde um momento." }, { status: 429 });
    }
    if (result.reason === "unavailable") {
      return NextResponse.json({ mensagem: "Serviço temporariamente indisponível." }, { status: 503 });
    }
    return NextResponse.json({ mensagem: "E-mail ou senha incorretos." }, { status: 401 });
  }

  const session = await validateSession(result.token);
  const ctx = session ? await loadAuthContext(session.user) : null;
  if (!perfilPermitido(perfil, ctx)) {
    await revokeSession(result.token);
    return NextResponse.json({ mensagem: "Este usuário não tem acesso a esse perfil." }, { status: 403 });
  }

  const response = NextResponse.json({ autenticado: true });
  definirCookie(response, SESSION_COOKIE, result.token, result.expiresAt);
  return response;
}
