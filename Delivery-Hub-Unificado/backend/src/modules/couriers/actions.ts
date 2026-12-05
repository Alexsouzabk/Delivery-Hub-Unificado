"use server";

import { revalidatePath } from "next/cache";
import { ForbiddenError, ConflictError, NotFoundError } from "@/lib/errors";
import { getRequestMeta } from "@/modules/audit/request";
import { requireCourierContext, requireScope } from "@/modules/auth/context";
import {
  cancelDeliveryJobSchema,
  createCourierSchema,
  courierAccountStatusSchema,
  courierAvailabilitySchema,
  courierDocumentSchema,
  courierJobActionSchema,
  dispatchDeliverySchema,
  reviewCourierDocumentSchema,
} from "./schemas";
import {
  cancelDeliveryJob,
  createCourier,
  dispatchDelivery,
  performCourierJobAction,
  reviewCourierDocument,
  setCourierAccountStatus,
  setCourierAvailability,
  submitCourierDocument,
} from "./service";

export interface CourierActionState {
  ok?: boolean;
  error?: string;
  message?: string;
  confirmationCode?: string;
}

function validationError() {
  return { error: "Confira os dados informados e tente novamente." };
}

function domainError(error: unknown, fallback: string) {
  if (error instanceof ConflictError || error instanceof NotFoundError) return { error: error.message };
  if (error instanceof ForbiddenError) return { error: "Você não tem permissão para realizar esta operação." };
  console.error(fallback, error);
  return { error: fallback };
}

export async function createCourierAction(_prev: CourierActionState, formData: FormData): Promise<CourierActionState> {
  const ctx = await requireScope("tenant");
  const parsed = createCourierSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError();
  try {
    await createCourier(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/loja/motoboys");
    revalidatePath("/loja/funcionarios");
    return { ok: true, message: "Acesso de motoboy criado. Compartilhe a senha inicial diretamente." };
  } catch (error) {
    return domainError(error, "Não foi possível cadastrar o motoboy.");
  }
}

export async function setCourierAccountStatusAction(_prev: CourierActionState, formData: FormData): Promise<CourierActionState> {
  const ctx = await requireScope("tenant");
  const parsed = courierAccountStatusSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError();
  try {
    await setCourierAccountStatus(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/loja/motoboys");
    return { ok: true, message: parsed.data.status === "active" ? "Acesso reativado." : "Acesso desativado." };
  } catch (error) {
    return domainError(error, "Não foi possível atualizar o acesso do motoboy.");
  }
}

export async function submitCourierDocumentAction(_prev: CourierActionState, formData: FormData): Promise<CourierActionState> {
  const ctx = await requireCourierContext();
  const parsed = courierDocumentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError();
  try {
    await submitCourierDocument(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/motoboy");
    revalidatePath("/motoboy/documentos");
    return { ok: true, message: "Referência do documento enviada para revisão." };
  } catch (error) {
    return domainError(error, "Não foi possível enviar o documento.");
  }
}

export async function reviewCourierDocumentAction(_prev: CourierActionState, formData: FormData): Promise<CourierActionState> {
  const ctx = await requireScope("tenant");
  const parsed = reviewCourierDocumentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError();
  try {
    await reviewCourierDocument(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/loja/motoboys");
    revalidatePath("/motoboy/documentos");
    return { ok: true, message: parsed.data.status === "approved" ? "Documento aprovado." : "Documento rejeitado." };
  } catch (error) {
    return domainError(error, "Não foi possível revisar o documento.");
  }
}

export async function setCourierAvailabilityAction(_prev: CourierActionState, formData: FormData): Promise<CourierActionState> {
  const ctx = await requireCourierContext();
  const parsed = courierAvailabilitySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError();
  try {
    await setCourierAvailability(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/motoboy");
    return { ok: true, message: parsed.data.isOnline ? "Você está disponível para receber corridas." : "Você está indisponível." };
  } catch (error) {
    return domainError(error, "Não foi possível atualizar sua disponibilidade.");
  }
}

export async function dispatchDeliveryAction(_prev: CourierActionState, formData: FormData): Promise<CourierActionState> {
  const ctx = await requireScope("tenant");
  const [targetType, targetId] = String(formData.get("target") ?? "").split(":");
  const parsed = dispatchDeliverySchema.safeParse({
    targetType,
    targetId,
    courierId: formData.get("courierId"),
  });
  if (!parsed.success) return validationError();
  try {
    const result = await dispatchDelivery(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/loja/motoboys");
    revalidatePath("/loja/pedidos");
    revalidatePath("/motoboy");
    if (result.confirmationCode) {
      return {
        ok: true,
        confirmationCode: result.confirmationCode,
        message: "Corrida oferecida. Anote o código e compartilhe-o com o cliente; ele não será exibido novamente.",
      };
    }
    return {
      ok: true,
      message: "Corrida oferecida. O cliente receberá o código de entrega quando o motoboy retirar o pedido.",
    };
  } catch (error) {
    return domainError(error, "Não foi possível despachar a corrida.");
  }
}

export async function cancelDeliveryJobAction(_prev: CourierActionState, formData: FormData): Promise<CourierActionState> {
  const ctx = await requireScope("tenant");
  const parsed = cancelDeliveryJobSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError();
  try {
    await cancelDeliveryJob(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/loja/motoboys");
    revalidatePath("/motoboy");
    return { ok: true, message: "Oferta cancelada." };
  } catch (error) {
    return domainError(error, "Não foi possível cancelar a corrida.");
  }
}

export async function courierJobAction(_prev: CourierActionState, formData: FormData): Promise<CourierActionState> {
  const ctx = await requireCourierContext();
  const parsed = courierJobActionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError();
  try {
    await performCourierJobAction(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/motoboy");
    revalidatePath("/motoboy/corridas");
    revalidatePath("/motoboy/ganhos");
    revalidatePath("/loja/motoboys");
    revalidatePath("/loja/pedidos");
    revalidatePath("/marketplace/pedidos");
    return { ok: true, message: parsed.data.action === "deliver" ? "Entrega confirmada." : "Etapa da corrida atualizada." };
  } catch (error) {
    return domainError(error, "Não foi possível atualizar a corrida.");
  }
}
