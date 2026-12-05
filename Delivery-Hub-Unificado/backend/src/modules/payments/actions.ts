"use server";

import { revalidatePath } from "next/cache";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { getRequestMeta } from "@/modules/audit/request";
import { requireScope } from "@/modules/auth/context";
import { reconcilePaymentSchema, paymentSettingsSchema } from "./schemas";
import { reconcilePayment, updatePaymentSettings } from "./service";

export interface PaymentActionState {
  ok?: boolean;
  error?: string;
  message?: string;
  webhookSecret?: string;
}

export async function updatePaymentSettingsAction(_prev: PaymentActionState, formData: FormData): Promise<PaymentActionState> {
  const ctx = await requireScope("tenant");
  const parsed = paymentSettingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Confira os dados de pagamento informados." };
  try {
    const result = await updatePaymentSettings(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/loja/pagamentos");
    return {
      ok: true,
      webhookSecret: result.webhookSecret ?? undefined,
      message: result.webhookSecret
        ? "Configuração salva. Guarde o segredo do webhook; ele não será exibido novamente."
        : "Configuração de pagamento salva.",
    };
  } catch (error) {
    if (error instanceof ConflictError || error instanceof NotFoundError) return { error: error.message };
    if (error instanceof ForbiddenError) return { error: "Você não tem permissão para alterar pagamentos." };
    console.error("updatePaymentSettingsAction falhou", error);
    return { error: "Não foi possível salvar as configurações de pagamento." };
  }
}

export async function reconcilePaymentAction(_prev: PaymentActionState, formData: FormData): Promise<PaymentActionState> {
  const ctx = await requireScope("tenant");
  const parsed = reconcilePaymentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Confira os dados da conciliação." };
  try {
    await reconcilePayment(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/loja/pagamentos");
    revalidatePath("/loja/pedidos");
    revalidatePath("/loja/financeiro");
    revalidatePath("/marketplace/pedidos");
    return { ok: true, message: "Transação conciliada." };
  } catch (error) {
    if (error instanceof ConflictError || error instanceof NotFoundError) return { error: error.message };
    if (error instanceof ForbiddenError) return { error: "Você não tem permissão para conciliar pagamentos." };
    console.error("reconcilePaymentAction falhou", error);
    return { error: "Não foi possível conciliar a transação." };
  }
}
