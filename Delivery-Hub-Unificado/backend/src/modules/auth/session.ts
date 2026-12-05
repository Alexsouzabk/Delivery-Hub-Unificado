import "server-only";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { generateToken, hashToken } from "@/lib/security/tokens";
import type { RequestMeta } from "@/modules/audit/service";

export const SESSION_COOKIE = "dh_session";
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias, renovável (sliding)

export async function createSession(userId: string, meta: RequestMeta) {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(sessions).values({
    userId,
    tokenHash: hashToken(token),
    expiresAt,
    ip: meta.ip,
    userAgent: meta.userAgent?.slice(0, 300) ?? null,
  });
  return { token, expiresAt };
}

export interface ValidSession {
  sessionId: string;
  user: { id: string; email: string; name: string };
}

export async function validateSession(token: string): Promise<ValidSession | null> {
  const now = new Date();
  const [row] = await db
    .select({
      sessionId: sessions.id,
      expiresAt: sessions.expiresAt,
      userId: users.id,
      email: users.email,
      name: users.name,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(
        eq(sessions.tokenHash, hashToken(token)),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, now),
        eq(users.status, "active"),
      ),
    )
    .limit(1);
  if (!row) return null;

  // Renovação deslizante: só escreve quando metade do prazo já passou (evita um UPDATE por requisição).
  if (row.expiresAt.getTime() - now.getTime() < SESSION_TTL_MS / 2) {
    await db
      .update(sessions)
      .set({ expiresAt: new Date(now.getTime() + SESSION_TTL_MS), lastUsedAt: now })
      .where(eq(sessions.id, row.sessionId));
  }
  return { sessionId: row.sessionId, user: { id: row.userId, email: row.email, name: row.name } };
}

export async function revokeSession(token: string): Promise<void> {
  await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.tokenHash, hashToken(token)));
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
}
