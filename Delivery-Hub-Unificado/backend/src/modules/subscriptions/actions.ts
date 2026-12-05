"use server";

import { revalidatePath } from "next/cache";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { getRequestMeta } from "@/modules/audit/request";
import { requireScope } from "@/modules/auth/context";
import {
  assignSubscriptionSchema,
  createPlatformChargeSchema,
  createSubscriptionPlanSchema,
  settlePlatformChargeSchema,
} from "./schemas";
import {
  assignSubscription,
  createPlatformCharge,
  createSubscriptionPlan,
  generateSubscriptionCharges,
  settlePlatformCharge,
} from "./service";

export interface SubscriptionActionState {
  ok?: boolean;
  error?: string;
  message?: string;
}

function domainError(error: unknown, fallback: string) {
  if (error instanceof ConflictError || error instanceof NotFoundError) return { error: error.message };
  if (error instanceof ForbiddenError) return { error: "Você não tem permissão para esta operação." };
  console.error(fallback, error);
  return { error: fallback };
}

export async function createSubscriptionPlanAction(_prev: SubscriptionActionState, formData: FormData): Promise<SubscriptionActionState> {
  const ctx = await requireScope("platform");
  const parsed = createSubscriptionPlanSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Confira os dados do plano." };
  try {
    await createSubscriptionPlan(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/admin/assinaturas");
    return { ok: true, message: "Plano criado." };
  } catch (error) {
    return domainError(error, "Não foi possível criar o plano.");
  }
}

export async function assignSubscriptionAction(_prev: SubscriptionActionState, formData: FormData): Promise<SubscriptionActionState> {
  const ctx = await requireScope("platform");
  const parsed = assignSubscriptionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Confira a conta, o plano e a situação." };
  try {
    await assignSubscription(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/admin/assinaturas");
    return { ok: true, message: "Assinatura atribuída." };
  } catch (error) {
    return domainError(error, "Não foi possível atribuir a assinatura.");
  }
}

export async function generateSubscriptionChargesAction(_prev: SubscriptionActionState): Promise<SubscriptionActionState> {
  const ctx = await requireScope("platform");
  try {
    const result = await generateSubscriptionCharges(ctx, await getRequestMeta());
    revalidatePath("/admin/assinaturas");
    return { ok: true, message: `${result.monthlyCreated} mensalidade(s) e ${result.commissionCreated} comissão(ões) gerada(s).` };
  } catch (error) {
    return domainError(error, "Não foi possível gerar as cobranças.");
  }
}

export async function createPlatformChargeAction(_prev: SubscriptionActionState, formData: FormData): Promise<SubscriptionActionState> {
  const ctx = await requireScope("platform");
  const parsed = createPlatformChargeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Confira os dados da cobrança." };
  try {
    await createPlatformCharge(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/admin/assinaturas");
    return { ok: true, message: "Cobrança criada." };
  } catch (error) {
    return domainError(error, "Não foi possível criar a cobrança.");
  }
}

export async function settlePlatformChargeAction(_prev: SubscriptionActionState, formData: FormData): Promise<SubscriptionActionState> {
  const ctx = await requireScope("platform");
  const parsed = settlePlatformChargeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Confira a situação da cobrança." };
  try {
    await settlePlatformCharge(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/admin/assinaturas");
    return { ok: true, message: "Situação da cobrança atualizada." };
  } catch (error) {
    return domainError(error, "Não foi possível atualizar a cobrança.");
  }
}
