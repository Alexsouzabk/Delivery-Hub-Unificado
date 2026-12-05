"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { getRequestMeta } from "@/modules/audit/request";
import { requireScope } from "@/modules/auth/context";
import { requireCustomer } from "@/modules/customers/context";
import { checkoutSchema } from "./schemas";
import { createCheckout, markCustomerNotificationRead, markStoreNotificationRead, transitionOrder } from "./service";
import { transitionPosKitchenStatus } from "@/modules/erp/service";

export interface CheckoutActionState {
  error?: string;
}

export interface OrderActionState {
  ok?: boolean;
  error?: string;
}

export async function checkoutAction(_prev: CheckoutActionState, formData: FormData): Promise<CheckoutActionState> {
  const customer = await requireCustomer();
  let items: unknown;
  try {
    items = JSON.parse(String(formData.get("items") ?? ""));
  } catch {
    return { error: "A sacola está inválida. Revise os itens e tente novamente." };
  }
  const parsed = checkoutSchema.safeParse({
    checkoutKey: formData.get("checkoutKey"),
    addressId: formData.get("addressId"),
    customerNote: formData.get("customerNote"),
    paymentMethod: formData.get("paymentMethod"),
    items,
  });
  if (!parsed.success) return { error: "Confira o endereço e os itens da sacola." };
  try {
    await createCheckout(customer, parsed.data, await getRequestMeta());
  } catch (error) {
    if (error instanceof ConflictError || error instanceof NotFoundError) return { error: error.message };
    if (error instanceof ForbiddenError) return { error: "Você não pode finalizar esse pedido." };
    console.error("checkoutAction falhou", error);
    return { error: "Não foi possível finalizar os pedidos. Tente novamente." };
  }
  revalidatePath("/loja/pedidos");
  revalidatePath("/loja/notificacoes");
  redirect(`/marketplace/pedidos?created=${parsed.data.checkoutKey}`);
}

const transitionSchema = z.object({
  orderId: z.uuid(),
  source: z.enum(["marketplace", "pos"]).default("marketplace"),
  nextStatus: z.enum(["confirmed", "preparing", "ready", "awaiting_courier", "picked_up", "delivered", "cancelled"]),
  reason: z.string().trim().max(500).optional().default(""),
});

export async function transitionOrderAction(_prev: OrderActionState, formData: FormData): Promise<OrderActionState> {
  const ctx = await requireScope("tenant");
  const parsed = transitionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Dados inválidos para atualizar o pedido." };
  try {
    const meta = await getRequestMeta();
    const reason = parsed.data.nextStatus === "cancelled" ? parsed.data.reason : null;
    if (parsed.data.source === "pos") {
      await transitionPosKitchenStatus(ctx, parsed.data.orderId, parsed.data.nextStatus, reason, meta);
    } else {
      if (parsed.data.nextStatus === "picked_up" || parsed.data.nextStatus === "delivered") {
        return { error: "Status inválido para esse pedido." };
      }
      await transitionOrder(ctx, parsed.data.orderId, parsed.data.nextStatus, reason, meta);
    }
  } catch (error) {
    if (error instanceof ConflictError || error instanceof NotFoundError) return { error: error.message };
    if (error instanceof ForbiddenError) return { error: "Você não tem permissão para atualizar pedidos." };
    console.error("transitionOrderAction falhou", error);
    return { error: "Não foi possível atualizar o pedido. Tente novamente." };
  }
  revalidatePath("/loja/pedidos");
  revalidatePath("/loja/notificacoes");
  revalidatePath("/marketplace/pedidos");
  return { ok: true };
}

export async function markStoreNotificationReadAction(formData: FormData): Promise<void> {
  const ctx = await requireScope("tenant");
  const parsed = z.uuid().safeParse(formData.get("notificationId"));
  if (!parsed.success) throw new Error("Identificador de notificação inválido.");
  try {
    await markStoreNotificationRead(ctx, parsed.data);
  } catch (error) {
    if (error instanceof NotFoundError || error instanceof ForbiddenError) throw error;
    console.error("markStoreNotificationReadAction falhou", error);
    throw new Error("Não foi possível atualizar a notificação.");
  }
  revalidatePath("/loja/notificacoes");
}

export async function markCustomerNotificationReadAction(formData: FormData): Promise<void> {
  const customer = await requireCustomer();
  const parsed = z.uuid().safeParse(formData.get("notificationId"));
  if (!parsed.success) throw new Error("Identificador de notificação inválido.");
  try {
    await markCustomerNotificationRead(customer, parsed.data);
  } catch (error) {
    if (error instanceof NotFoundError) throw error;
    console.error("markCustomerNotificationReadAction falhou", error);
    throw new Error("Não foi possível atualizar a notificação.");
  }
  revalidatePath("/marketplace/pedidos");
}
