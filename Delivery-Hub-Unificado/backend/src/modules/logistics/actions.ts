"use server";

import { revalidatePath } from "next/cache";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { requireScope } from "@/modules/auth/context";
import { getRequestMeta } from "@/modules/audit/request";
import { createDeliveryZoneSchema, coordinatesSchema, zoneStatusSchema } from "./schemas";
import {
  autoDistributeReadyDeliveries,
  createDeliveryZone,
  geocodeStore,
  saveStoreCoordinates,
  setDeliveryZoneStatus,
} from "./service";

export interface LogisticsActionState {
  ok?: boolean;
  error?: string;
  message?: string;
}

function domainError(error: unknown, fallback: string) {
  if (error instanceof ConflictError || error instanceof NotFoundError) return { error: error.message };
  if (error instanceof ForbiddenError) return { error: "Você não tem permissão para realizar esta operação." };
  console.error(fallback, error);
  return { error: fallback };
}

export async function saveLogisticsCoordinatesAction(_prev: LogisticsActionState, formData: FormData): Promise<LogisticsActionState> {
  const ctx = await requireScope("tenant");
  const parsed = coordinatesSchema.safeParse({ latitude: formData.get("latitude"), longitude: formData.get("longitude") });
  if (!parsed.success) return { error: "Informe latitude e longitude válidas." };
  try {
    await saveStoreCoordinates(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/loja/logistica");
    revalidatePath("/loja/configuracoes");
    return { ok: true, message: "Coordenadas da loja atualizadas." };
  } catch (error) {
    return domainError(error, "Não foi possível salvar as coordenadas.");
  }
}

export async function geocodeStoreAction(_prev: LogisticsActionState): Promise<LogisticsActionState> {
  const ctx = await requireScope("tenant");
  try {
    await geocodeStore(ctx, await getRequestMeta());
    revalidatePath("/loja/logistica");
    revalidatePath("/loja/configuracoes");
    return { ok: true, message: "Endereço da loja geocodificado." };
  } catch (error) {
    return domainError(error, "Não foi possível geocodificar a loja.");
  }
}

export async function createDeliveryZoneAction(_prev: LogisticsActionState, formData: FormData): Promise<LogisticsActionState> {
  const ctx = await requireScope("tenant");
  const parsed = createDeliveryZoneSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Confira nome, CEPs e valores da zona." };
  try {
    await createDeliveryZone(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/loja/logistica");
    return { ok: true, message: "Zona de entrega criada." };
  } catch (error) {
    return domainError(error, "Não foi possível criar a zona.");
  }
}

export async function setDeliveryZoneStatusAction(_prev: LogisticsActionState, formData: FormData): Promise<LogisticsActionState> {
  const ctx = await requireScope("tenant");
  const parsed = zoneStatusSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Dados da zona inválidos." };
  try {
    await setDeliveryZoneStatus(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/loja/logistica");
    return { ok: true, message: parsed.data.isActive ? "Zona ativada." : "Zona desativada." };
  } catch (error) {
    return domainError(error, "Não foi possível atualizar a zona.");
  }
}

export async function autoDistributeAction(_prev: LogisticsActionState): Promise<LogisticsActionState> {
  const ctx = await requireScope("tenant");
  try {
    const result = await autoDistributeReadyDeliveries(ctx, await getRequestMeta());
    revalidatePath("/loja/logistica");
    revalidatePath("/loja/motoboys");
    revalidatePath("/loja/pedidos");
    revalidatePath("/motoboy");
    return { ok: true, message: result.assigned ? `${result.assigned} corrida(s) distribuída(s).` : "Não há entregas aguardando distribuição." };
  } catch (error) {
    return domainError(error, "Não foi possível distribuir as corridas.");
  }
}
