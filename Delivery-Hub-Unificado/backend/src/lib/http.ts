import "server-only";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import type { AuthContext } from "@/lib/permissions";
import { getAuthContext } from "@/modules/auth/context";
import { getCustomerContext } from "@/modules/customers/context";

export class NaoAutenticado extends Error {}
export class CorpoInvalido extends Error {}
/** Recurso que depende de um provedor externo (gateway, SMS, storage) ainda não configurado. */
export class NaoConfigurado extends Error {}

export type ContextoCliente = NonNullable<Awaited<ReturnType<typeof getCustomerContext>>>;

/** Contexto do admin da plataforma; qualquer outro perfil recebe 401/403. */
export async function contextoAdmin(): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) throw new NaoAutenticado();
  if (ctx.scope !== "platform") throw new ForbiddenError();
  return ctx;
}

export async function contextoLojista(): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) throw new NaoAutenticado();
  if (ctx.scope !== "tenant" || !ctx.roles.some((role) => role.startsWith("store_"))) throw new ForbiddenError();
  return ctx;
}

export async function contextoEntregador(): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) throw new NaoAutenticado();
  if (!ctx.roles.some((role) => role === "courier_own" || role === "courier_third_party")) throw new ForbiddenError();
  return ctx;
}

export async function contextoCliente(): Promise<ContextoCliente> {
  const customer = await getCustomerContext();
  if (!customer) throw new NaoAutenticado();
  return customer;
}

export async function lerCorpo<T>(request: Request, schema: ZodType<T>): Promise<T> {
  let corpo: unknown;
  try { corpo = await request.json(); } catch { throw new CorpoInvalido(); }
  return schema.parse(corpo);
}

export const uuidSchema = (valor: string) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(valor)) throw new NotFoundError("Registro não encontrado.");
  return valor;
};

/** Executa o handler e traduz erros conhecidos para o formato { mensagem, erros } que o frontend lê. */
export async function responder(fn: () => Promise<unknown>, status = 200) {
  try {
    const corpo = await fn();
    if (corpo === undefined) return new NextResponse(null, { status: 204 });
    return NextResponse.json(corpo, { status });
  } catch (err) {
    if (err instanceof NaoAutenticado) return NextResponse.json({ mensagem: "Faça login para continuar." }, { status: 401 });
    if (err instanceof ForbiddenError) return NextResponse.json({ mensagem: "Acesso negado." }, { status: 403 });
    if (err instanceof NotFoundError) return NextResponse.json({ mensagem: err.message }, { status: 404 });
    if (err instanceof ConflictError) return NextResponse.json({ mensagem: err.message }, { status: 409 });
    if (err instanceof NaoConfigurado) return NextResponse.json({ mensagem: err.message }, { status: 501 });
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
