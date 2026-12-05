import "server-only";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import type { AuthContext } from "@/lib/permissions";
import { getAuthContext } from "@/modules/auth/context";

class NaoAutenticado extends Error {}
class CorpoInvalido extends Error {}

/** Contexto do admin da plataforma; qualquer outro perfil recebe 401/403. */
export async function contextoAdmin(): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) throw new NaoAutenticado();
  if (ctx.scope !== "platform") throw new ForbiddenError();
  return ctx;
}

export async function lerCorpo<T>(request: Request, schema: ZodType<T>): Promise<T> {
  let corpo: unknown;
  try { corpo = await request.json(); } catch { throw new CorpoInvalido(); }
  return schema.parse(corpo);
}

/** Executa o handler e traduz erros conhecidos para o formato { mensagem, erros } que o frontend lê. */
export async function responder(fn: () => Promise<unknown>, status = 200) {
  try {
    return NextResponse.json(await fn(), { status });
  } catch (err) {
    if (err instanceof NaoAutenticado) return NextResponse.json({ mensagem: "Faça login para continuar." }, { status: 401 });
    if (err instanceof ForbiddenError) return NextResponse.json({ mensagem: "Acesso negado." }, { status: 403 });
    if (err instanceof NotFoundError) return NextResponse.json({ mensagem: err.message }, { status: 404 });
    if (err instanceof ConflictError) return NextResponse.json({ mensagem: err.message }, { status: 409 });
    if (err instanceof CorpoInvalido) return NextResponse.json({ mensagem: "JSON inválido." }, { status: 400 });
    if (err instanceof ZodError) {
      const erros: Record<string, string> = {};
      for (const i of err.issues) erros[i.path.join(".") || "geral"] ??= i.message;
      return NextResponse.json({ mensagem: "Verifique os campos informados.", erros }, { status: 422 });
    }
    console.error(err);
    return NextResponse.json({ mensagem: "Erro inesperado no servidor. Tente novamente." }, { status: 500 });
  }
}
