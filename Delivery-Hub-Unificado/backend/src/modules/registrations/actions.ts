"use server";

import { revalidatePath } from "next/cache";
import { ConflictError } from "@/lib/errors";
import { getRequestMeta } from "@/modules/audit/request";
import { requireScope } from "@/modules/auth/context";
import { partnerRegistrationSchema, partnerRegistrationStatusSchema } from "./schemas";
import { submitPartnerRegistration, updatePartnerRegistrationStatus } from "./service";

export interface PartnerRegistrationState {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
}

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const result: Record<string, string> = {};
  for (const issue of issues) result[String(issue.path[0])] ??= issue.message;
  return result;
}

export async function submitPartnerRegistrationAction(
  _prev: PartnerRegistrationState,
  formData: FormData,
): Promise<PartnerRegistrationState> {
  const parsed = partnerRegistrationSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues) };
  try {
    await submitPartnerRegistration(parsed.data, await getRequestMeta());
  } catch (error) {
    if (error instanceof ConflictError) return { error: error.message };
    console.error("submitPartnerRegistrationAction falhou", error);
    return { error: "Não foi possível enviar sua solicitação. Tente novamente." };
  }
  return { ok: true };
}

export async function updatePartnerRegistrationStatusAction(
  _prev: PartnerRegistrationState,
  formData: FormData,
): Promise<PartnerRegistrationState> {
  const ctx = await requireScope("platform");
  if (!ctx.roles.includes("platform_admin")) return { error: "Você não tem permissão para alterar solicitações." };
  const parsed = partnerRegistrationStatusSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Solicitação inválida. Atualize a página e tente novamente." };
  try {
    await updatePartnerRegistrationStatus(ctx, parsed.data.requestId, parsed.data.status, await getRequestMeta());
  } catch (error) {
    if (error instanceof ConflictError) return { error: error.message };
    console.error("updatePartnerRegistrationStatusAction falhou", error);
    return { error: "Não foi possível atualizar a solicitação." };
  }
  revalidatePath("/admin/cadastros");
  return { ok: true };
}
