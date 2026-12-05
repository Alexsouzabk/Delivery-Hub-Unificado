import "server-only";
import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { withRls } from "@/db";
import { partnerRegistrationRequests } from "@/db/schema";
import { ConflictError, pgErrorCode } from "@/lib/errors";
import { requirePlatform } from "@/lib/permissions";
import { rateLimit } from "@/lib/security/rate-limit";
import { sha256 } from "@/lib/security/tokens";
import { recordAudit, type RequestMeta } from "@/modules/audit/service";
import { rlsFromContext } from "@/modules/auth/context";
import type { AuthContext } from "@/lib/permissions";
import type { PartnerRegistrationInput } from "./schemas";

export async function submitPartnerRegistration(input: PartnerRegistrationInput, meta: RequestMeta) {
  try {
    const [byIp, byEmail] = await Promise.all([
      rateLimit(`partner-registration:ip:${meta.ip ?? "unknown"}`, 5, 3600),
      rateLimit(`partner-registration:email:${sha256(input.email)}`, 3, 3600),
    ]);
    if (!byIp.allowed || !byEmail.allowed) {
      throw new ConflictError("Limite de solicitações atingido. Tente novamente mais tarde.");
    }
  } catch (error) {
    if (error instanceof ConflictError) throw error;
    console.error("Rate limit de cadastro de parceiros indisponível; cadastro negado", error);
    throw new Error("Cadastro temporariamente indisponível.");
  }

  try {
    return await withRls({ scope: "anonymous" }, async (tx) => {
      const requestId = randomUUID();
      await tx.insert(partnerRegistrationRequests).values({
        id: requestId,
        kind: input.kind,
        name: input.name,
        email: input.email,
        phone: input.phone,
        city: input.city,
        businessName: input.kind === "business" ? input.businessName : null,
        vehicle: input.kind === "courier" ? input.vehicle : null,
      });

      await recordAudit(tx, {
        action: "partner.registration.submitted",
        entityType: "partner_registration_request",
        entityId: requestId,
        metadata: { kind: input.kind },
        meta,
      });
      return { id: requestId };
    });
  } catch (error) {
    if (pgErrorCode(error) === "23505") {
      throw new ConflictError("Já recebemos uma solicitação pendente com este e-mail.");
    }
    throw error;
  }
}

export async function listPartnerRegistrations(ctx: AuthContext) {
  requirePlatform(ctx);
  return withRls(rlsFromContext(ctx), (tx) =>
    tx.select().from(partnerRegistrationRequests).orderBy(
      desc(partnerRegistrationRequests.createdAt),
    ),
  );
}

export async function updatePartnerRegistrationStatus(
  ctx: AuthContext,
  requestId: string,
  status: "pending" | "contacted" | "rejected",
  meta: RequestMeta,
) {
  requirePlatform(ctx);
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [request] = await tx.update(partnerRegistrationRequests)
      .set({ status, updatedAt: new Date() })
      .where(eq(partnerRegistrationRequests.id, requestId))
      .returning({
        id: partnerRegistrationRequests.id,
        kind: partnerRegistrationRequests.kind,
      });
    if (!request) throw new ConflictError("Solicitação não encontrada.");
    await recordAudit(tx, {
      action: "partner.registration.status_updated",
      entityType: "partner_registration_request",
      entityId: request.id,
      actorUserId: ctx.userId,
      metadata: { kind: request.kind, status },
      meta,
    });
  });
}
