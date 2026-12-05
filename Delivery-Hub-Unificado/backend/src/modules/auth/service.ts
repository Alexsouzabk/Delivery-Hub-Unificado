import "server-only";
import { eq, sql } from "drizzle-orm";
import { db, withRls } from "@/db";
import { users } from "@/db/schema";
import { verifyPassword } from "@/lib/security/password";
import { rateLimit } from "@/lib/security/rate-limit";
import { sha256 } from "@/lib/security/tokens";
import { recordAudit, type RequestMeta } from "@/modules/audit/service";
import { loadAuthContext } from "./context";
import { createSession } from "./session";
import type { LoginInput } from "./schemas";

export type LoginResult =
  | { ok: true; token: string; expiresAt: Date }
  | { ok: false; reason: "invalid" | "rate_limited" | "unavailable"; retryAfterSeconds?: number };

const IP_LIMIT = { limit: 20, windowSeconds: 600 };
const EMAIL_LIMIT = { limit: 5, windowSeconds: 900 };

export async function login(input: LoginInput, meta: RequestMeta): Promise<LoginResult> {
  const emailKey = sha256(input.email); // evita guardar e-mail em claro no Redis

  try {
    const [byIp, byEmail] = await Promise.all([
      rateLimit(`login:ip:${meta.ip ?? "unknown"}`, IP_LIMIT.limit, IP_LIMIT.windowSeconds),
      rateLimit(`login:email:${emailKey}`, EMAIL_LIMIT.limit, EMAIL_LIMIT.windowSeconds),
    ]);
    if (!byIp.allowed || !byEmail.allowed) {
      return {
        ok: false,
        reason: "rate_limited",
        retryAfterSeconds: Math.max(byIp.allowed ? 0 : byIp.retryAfterSeconds, byEmail.allowed ? 0 : byEmail.retryAfterSeconds),
      };
    }
  } catch (err) {
    console.error("Rate limit indisponível; login negado (fail closed)", err);
    return { ok: false, reason: "unavailable" }; // fail closed
  }

  const [user] = await db.select().from(users).where(sql`lower(${users.email}) = ${input.email}`).limit(1);
  const passwordOk = await verifyPassword(user?.passwordHash, input.password);

  if (!user || !passwordOk || user.status !== "active") {
    await withRls({ scope: "anonymous" }, (tx) =>
      recordAudit(tx, {
        action: "auth.login.failure",
        entityType: "user",
        entityId: user?.id ?? null,
        metadata: { emailHash: emailKey },
        meta,
      }),
    );
    return { ok: false, reason: "invalid" };
  }

  const session = await createSession(user.id, meta);
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));

  const ctx = await loadAuthContext({ id: user.id, email: user.email, name: user.name });
  const rls = ctx?.tenantId
    ? ({ scope: "tenant", tenantId: ctx.tenantId, userId: user.id } as const)
    : ctx?.scope === "platform"
      ? ({ scope: "platform", userId: user.id } as const)
      : ({ scope: "anonymous", userId: user.id } as const);
  await withRls(rls, (tx) =>
    recordAudit(tx, {
      action: "auth.login.success",
      entityType: "user",
      entityId: user.id,
      tenantId: ctx?.tenantId ?? null,
      actorUserId: user.id,
      meta,
    }),
  );

  return { ok: true, token: session.token, expiresAt: session.expiresAt };
}
