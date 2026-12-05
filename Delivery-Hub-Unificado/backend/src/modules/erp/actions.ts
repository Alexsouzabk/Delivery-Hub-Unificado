"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { getRequestMeta } from "@/modules/audit/request";
import { requireScope } from "@/modules/auth/context";
import {
  cashMovementSchema,
  closeRegisterSchema,
  employeeSchema,
  employeeStatusSchema,
  financialEntrySchema,
  inventoryMovementSchema,
  openRegisterSchema,
  posSaleSchema,
  settleEntrySchema,
} from "./schemas";
import {
  closeCashRegister,
  createEmployee,
  createFinancialEntry,
  createPosSale,
  openCashRegister,
  recordCashMovement,
  recordInventoryMovement,
  setEmployeeStatus,
  settleFinancialEntry,
} from "./service";

export interface ErpActionState {
  ok?: boolean;
  error?: string;
  message?: string;
  saleNumber?: string;
  changeGiven?: string;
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

export async function createPosSaleAction(_prev: ErpActionState, formData: FormData): Promise<ErpActionState> {
  const ctx = await requireScope("tenant");
  let items: unknown;
  try {
    items = JSON.parse(String(formData.get("items") ?? ""));
  } catch {
    return { error: "A lista de produtos está inválida." };
  }
  const parsed = posSaleSchema.safeParse({
    saleKey: formData.get("saleKey"),
    saleType: formData.get("saleType"),
    customerName: formData.get("customerName"),
    customerPhone: formData.get("customerPhone"),
    deliveryAddress: formData.get("deliveryAddress"),
    notes: formData.get("notes"),
    cashReceived: formData.get("cashReceived"),
    items,
  });
  if (!parsed.success) return validationError();
  try {
    const sale = await createPosSale(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/loja/pdv");
    revalidatePath("/loja/caixa");
    revalidatePath("/loja/estoque");
    revalidatePath("/loja/pedidos");
    revalidatePath("/loja/relatorios");
    return {
      ok: true,
      saleNumber: sale.publicNumber,
      changeGiven: sale.changeGiven,
      message: "Venda registrada em dinheiro e enviada para a cozinha.",
    };
  } catch (error) {
    return domainError(error, "Não foi possível registrar a venda.");
  }
}

export async function openCashRegisterAction(_prev: ErpActionState, formData: FormData): Promise<ErpActionState> {
  const ctx = await requireScope("tenant");
  const parsed = openRegisterSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError();
  try {
    await openCashRegister(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/loja/caixa");
    revalidatePath("/loja/pdv");
    return { ok: true, message: "Caixa aberto." };
  } catch (error) {
    return domainError(error, "Não foi possível abrir o caixa.");
  }
}

export async function closeCashRegisterAction(_prev: ErpActionState, formData: FormData): Promise<ErpActionState> {
  const ctx = await requireScope("tenant");
  const parsed = closeRegisterSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError();
  try {
    const result = await closeCashRegister(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/loja/caixa");
    revalidatePath("/loja/pdv");
    return {
      ok: true,
      message: `Caixa fechado. Esperado: R$ ${result.expected.replace(".", ",")}; contado: R$ ${result.counted.replace(".", ",")}; diferença: R$ ${result.difference.replace(".", ",")}.`,
    };
  } catch (error) {
    return domainError(error, "Não foi possível fechar o caixa.");
  }
}

export async function recordCashMovementAction(_prev: ErpActionState, formData: FormData): Promise<ErpActionState> {
  const ctx = await requireScope("tenant");
  const parsed = cashMovementSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError();
  try {
    await recordCashMovement(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/loja/caixa");
    return { ok: true, message: "Movimentação de caixa registrada." };
  } catch (error) {
    return domainError(error, "Não foi possível registrar a movimentação.");
  }
}

export async function recordInventoryMovementAction(_prev: ErpActionState, formData: FormData): Promise<ErpActionState> {
  const ctx = await requireScope("tenant");
  const parsed = inventoryMovementSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError();
  try {
    await recordInventoryMovement(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/loja/estoque");
    revalidatePath("/loja/pdv");
    revalidatePath("/loja/relatorios");
    return { ok: true, message: "Estoque atualizado e movimentação registrada." };
  } catch (error) {
    return domainError(error, "Não foi possível atualizar o estoque.");
  }
}

export async function createFinancialEntryAction(_prev: ErpActionState, formData: FormData): Promise<ErpActionState> {
  const ctx = await requireScope("tenant");
  const parsed = financialEntrySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError();
  try {
    await createFinancialEntry(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/loja/financeiro");
    revalidatePath("/loja/relatorios");
    return { ok: true, message: "Conta registrada." };
  } catch (error) {
    return domainError(error, "Não foi possível registrar a conta.");
  }
}

export async function settleFinancialEntryAction(_prev: ErpActionState, formData: FormData): Promise<ErpActionState> {
  const ctx = await requireScope("tenant");
  const parsed = settleEntrySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError();
  try {
    await settleFinancialEntry(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/loja/financeiro");
    revalidatePath("/loja/caixa");
    revalidatePath("/loja/relatorios");
    return { ok: true, message: parsed.data.method === "cash"
      ? "Baixa registrada em dinheiro no caixa."
      : "Baixa registrada manualmente; nenhuma confirmação externa foi consultada." };
  } catch (error) {
    return domainError(error, "Não foi possível baixar a conta.");
  }
}

export async function createEmployeeAction(_prev: ErpActionState, formData: FormData): Promise<ErpActionState> {
  const ctx = await requireScope("tenant");
  const parsed = employeeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError();
  try {
    await createEmployee(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/loja/funcionarios");
    return { ok: true, message: "Acesso do funcionário criado." };
  } catch (error) {
    return domainError(error, "Não foi possível criar o acesso do funcionário.");
  }
}

export async function setEmployeeStatusAction(_prev: ErpActionState, formData: FormData): Promise<ErpActionState> {
  const ctx = await requireScope("tenant");
  const parsed = employeeStatusSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError();
  try {
    await setEmployeeStatus(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/loja/funcionarios");
    return { ok: true, message: parsed.data.status === "active" ? "Acesso reativado." : "Acesso desativado." };
  } catch (error) {
    return domainError(error, "Não foi possível atualizar o acesso do funcionário.");
  }
}
