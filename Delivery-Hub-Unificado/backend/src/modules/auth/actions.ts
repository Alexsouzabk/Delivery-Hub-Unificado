"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "@/lib/env";
import { loginSchema } from "./schemas";
import { login } from "./service";
import { SESSION_COOKIE, revokeSession } from "./session";
import { getAuthContext, rlsFromContext } from "./context";
import { withRls } from "@/db";
import { recordAudit } from "@/modules/audit/service";

export interface LoginState {
  error?: string;
}

async function requestMeta() {
  const h = await headers();
  // x-forwarded-for só é confiável atrás de proxy/CDN que o sobrescreva. Ver README (limitações).
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  return { ip, userAgent: h.get("user-agent") };
}

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };

  const result = await login(parsed.data, await requestMeta());
  if (!result.ok) {
    if (result.reason === "rate_limited") {
      const min = Math.ceil((result.retryAfterSeconds ?? 60) / 60);
      return { error: `Muitas tentativas. Tente novamente em cerca de ${min} min.` };
    }
    if (result.reason === "unavailable") return { error: "Serviço temporariamente indisponível. Tente novamente." };
    return { error: "E-mail ou senha incorretos." };
  }

  (await cookies()).set(SESSION_COOKIE, result.token, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: result.expiresAt,
  });
  redirect("/");
}

export async function logoutAction(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  const ctx = await getAuthContext();
  const meta = await requestMeta();
  if (token) await revokeSession(token);
  if (ctx) {
    await withRls(rlsFromContext(ctx), (tx) =>
      recordAudit(tx, { action: "auth.logout", entityType: "user", entityId: ctx.userId, tenantId: ctx.tenantId, actorUserId: ctx.userId, meta }),
    );
  }
  jar.delete(SESSION_COOKIE);
  redirect("/login");
}
