import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, withRls } from "@/db";
import { customerAddresses, customerSessions, customers, users } from "@/db/schema";
import { ConflictError, NotFoundError, pgErrorCode } from "@/lib/errors";
import { hashPassword, verifyPassword } from "@/lib/security/password";
import { rateLimit } from "@/lib/security/rate-limit";
import { generateToken, hashToken, sha256 } from "@/lib/security/tokens";
import { recordAudit, type RequestMeta } from "@/modules/audit/service";
import type { CustomerAddressInput } from "./schemas";
import { createCustomerSession } from "./session";

export type CustomerLoginResult =
  | { ok: true; token: string; expiresAt: Date }
  | { ok: false; reason: "invalid" | "rate_limited" | "unavailable"; retryAfterSeconds?: number };

async function checkRateLimit(email: string, meta: RequestMeta) {
  const emailKey = sha256(email);
  try {
    const [byIp, byEmail] = await Promise.all([
      rateLimit(`customer-login:ip:${meta.ip ?? "unknown"}`, 20, 600),
      rateLimit(`customer-login:email:${emailKey}`, 5, 900),
    ]);
    return byIp.allowed && byEmail.allowed
      ? { allowed: true as const }
      : { allowed: false as const, retryAfterSeconds: Math.max(byIp.allowed ? 0 : byIp.retryAfterSeconds, byEmail.allowed ? 0 : byEmail.retryAfterSeconds) };
  } catch (error) {
    console.error("Rate limit de clientes indisponível; login negado", error);
    return { unavailable: true as const };
  }
}

export async function registerCustomer(input: {
  name: string;
  email: string;
  phone: string | null;
  password: string;
}, meta: RequestMeta) {
  let registrationLimit;
  try {
    registrationLimit = await rateLimit(`customer-register:ip:${meta.ip ?? "unknown"}`, 5, 3600);
  } catch (error) {
    console.error("Rate limit de cadastro indisponível; cadastro negado", error);
    throw new Error("Cadastro temporariamente indisponível.");
  }
  if (!registrationLimit.allowed) throw new ConflictError("Limite de cadastros atingido. Tente novamente mais tarde.");
  const passwordHash = await hashPassword(input.password);
  const token = generateToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  try {
    const customer = await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ name: input.name, email: input.email, passwordHash })
        .returning({ id: users.id });
      if (!user) throw new Error("Falha ao criar usuário do cliente.");
      await tx.execute(sql`select set_config('app.scope', 'anonymous', true), set_config('app.tenant_id', '', true), set_config('app.user_id', ${user.id}, true)`);
      const [created] = await tx
        .insert(customers)
        .values({ userId: user.id, phone: input.phone })
        .returning({ id: customers.id });
      if (!created) throw new Error("Falha ao criar perfil do cliente.");
      await tx.insert(customerSessions).values({
        customerId: created.id,
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt,
        ip: meta.ip,
        userAgent: meta.userAgent?.slice(0, 300) ?? null,
      });
      await recordAudit(tx, {
        action: "customer.registered",
        entityType: "customer",
        entityId: created.id,
        actorUserId: user.id,
        meta,
      });
      return { ...created, userId: user.id };
    });
    return { customer, token, expiresAt };
  } catch (error) {
    if (pgErrorCode(error) === "23505") throw new ConflictError("Já existe uma conta com este e-mail.");
    throw error;
  }
}

export async function loginCustomer(
  input: { email: string; password: string },
  meta: RequestMeta,
): Promise<CustomerLoginResult> {
  const limit = await checkRateLimit(input.email, meta);
  if ("unavailable" in limit) return { ok: false, reason: "unavailable" };
  if (!limit.allowed) return { ok: false, reason: "rate_limited", retryAfterSeconds: limit.retryAfterSeconds };

  const [user] = await db.select().from(users).where(eq(users.email, input.email)).limit(1);
  const passwordOk = await verifyPassword(user?.passwordHash, input.password);
  if (!user || !passwordOk || user.status !== "active") return { ok: false, reason: "invalid" };

  const [customer] = await withRls({ scope: "anonymous", userId: user.id }, (tx) =>
    tx.select({ id: customers.id }).from(customers).where(eq(customers.userId, user.id)).limit(1),
  );
  if (!customer) return { ok: false, reason: "invalid" };

  const session = await createCustomerSession(customer.id, user.id, meta);
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
  await withRls({ scope: "anonymous", userId: user.id }, (tx) =>
    recordAudit(tx, {
      action: "customer.login.success",
      entityType: "customer",
      entityId: customer.id,
      actorUserId: user.id,
      meta,
    }),
  );
  return { ok: true, token: session.token, expiresAt: session.expiresAt };
}

export async function listCustomerAddresses(ctx: { id: string; userId: string }) {
  return withRls({ scope: "anonymous", userId: ctx.userId }, (tx) =>
    tx.select().from(customerAddresses).where(eq(customerAddresses.customerId, ctx.id)).orderBy(desc(customerAddresses.isDefault)),
  );
}

export async function addCustomerAddress(
  ctx: { id: string; userId: string },
  input: CustomerAddressInput,
  meta: RequestMeta,
) {
  try {
    return await withRls({ scope: "anonymous", userId: ctx.userId }, async (tx) => {
      if (input.isDefault) {
        await tx
          .update(customerAddresses)
          .set({ isDefault: false, updatedAt: new Date() })
          .where(eq(customerAddresses.customerId, ctx.id));
      }
      const [address] = await tx
        .insert(customerAddresses)
        .values({ ...input, customerId: ctx.id })
        .returning({ id: customerAddresses.id });
      if (!address) throw new Error("Falha ao salvar o endereço.");
      await recordAudit(tx, {
        action: "customer.address.created",
        entityType: "customer_address",
        entityId: address.id,
        actorUserId: ctx.userId,
        metadata: { label: input.label },
        meta,
      });
      return address;
    });
  } catch (error) {
    if (pgErrorCode(error) === "23505") throw new ConflictError("Não foi possível definir esse endereço como padrão. Atualize e tente novamente.");
    throw error;
  }
}

export async function deleteCustomerAddress(
  ctx: { id: string; userId: string },
  addressId: string,
  meta: RequestMeta,
) {
  return withRls({ scope: "anonymous", userId: ctx.userId }, async (tx) => {
    const [address] = await tx
      .delete(customerAddresses)
      .where(and(eq(customerAddresses.id, addressId), eq(customerAddresses.customerId, ctx.id)))
      .returning({ id: customerAddresses.id, label: customerAddresses.label });
    if (!address) throw new NotFoundError("Endereço não encontrado.");
    await recordAudit(tx, {
      action: "customer.address.deleted",
      entityType: "customer_address",
      entityId: address.id,
      actorUserId: ctx.userId,
      metadata: { label: address.label },
      meta,
    });
  });
}
