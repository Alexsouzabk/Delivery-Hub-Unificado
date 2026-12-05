import "server-only";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db, withRls } from "@/db";
import { customerSessions, customers, users } from "@/db/schema";
import { generateToken, hashToken } from "@/lib/security/tokens";
import type { RequestMeta } from "@/modules/audit/service";

export const CUSTOMER_SESSION_COOKIE = "dh_customer_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export async function createCustomerSession(customerId: string, userId: string, meta: RequestMeta) {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(customerSessions).values({
    customerId,
    userId,
    tokenHash: hashToken(token),
    expiresAt,
    ip: meta.ip,
    userAgent: meta.userAgent?.slice(0, 300) ?? null,
  });
  return { token, expiresAt };
}

export async function validateCustomerSession(token: string) {
  const now = new Date();
  const [session] = await db
    .select({
      id: customerSessions.id,
      customerId: customerSessions.customerId,
      userId: customerSessions.userId,
      expiresAt: customerSessions.expiresAt,
      userStatus: users.status,
    })
    .from(customerSessions)
    .innerJoin(users, eq(users.id, customerSessions.userId))
    .where(and(
      eq(customerSessions.tokenHash, hashToken(token)),
      isNull(customerSessions.revokedAt),
      gt(customerSessions.expiresAt, now),
      eq(users.status, "active"),
    ))
    .limit(1);
  if (!session) return null;

  if (session.expiresAt.getTime() - now.getTime() < SESSION_TTL_MS / 2) {
    await db
      .update(customerSessions)
      .set({ expiresAt: new Date(now.getTime() + SESSION_TTL_MS), lastUsedAt: now })
      .where(eq(customerSessions.id, session.id));
  }

  const [customer] = await withRls({ scope: "anonymous", userId: session.userId }, (tx) =>
    tx
      .select({
        id: customers.id,
        userId: users.id,
        name: users.name,
        email: users.email,
        phone: customers.phone,
      })
      .from(customers)
      .innerJoin(users, eq(users.id, customers.userId))
      .where(and(eq(customers.id, session.customerId), eq(customers.userId, session.userId)))
      .limit(1),
  );
  return customer ?? null;
}

export async function revokeCustomerSession(token: string): Promise<void> {
  await db
    .update(customerSessions)
    .set({ revokedAt: new Date() })
    .where(eq(customerSessions.tokenHash, hashToken(token)));
}
