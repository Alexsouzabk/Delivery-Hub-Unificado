"use server";

import { revalidatePath } from "next/cache";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { requireScope } from "@/modules/auth/context";
import { getRequestMeta } from "@/modules/audit/request";
import { storeCategoriesSchema, storeReviewSchema, storeSettingsSchema } from "./schemas";
import { reviewStore, updateStoreCategories, updateStoreSettings } from "./service";

export interface StoreActionState {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
}

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const result: Record<string, string> = {};
  for (const issue of issues) result[String(issue.path[0])] ??= issue.message;
  return result;
}

export async function updateStoreSettingsAction(_prev: StoreActionState, formData: FormData): Promise<StoreActionState> {
  const ctx = await requireScope("tenant");
  const parsed = storeSettingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues) };
  try {
    await updateStoreSettings(ctx, parsed.data, await getRequestMeta());
  } catch (error) {
    if (error instanceof ForbiddenError) return { error: "Você não tem permissão para alterar as configurações." };
    if (error instanceof NotFoundError) return { error: error.message };
    console.error("updateStoreSettingsAction falhou", error);
    return { error: "Não foi possível salvar as configurações. Tente novamente." };
  }
  revalidatePath("/loja");
  revalidatePath("/loja/configuracoes");
  revalidatePath("/marketplace");
  return { ok: true };
}

export async function updateStoreCategoriesAction(_prev: StoreActionState, formData: FormData): Promise<StoreActionState> {
  const ctx = await requireScope("tenant");
  const parsed = storeCategoriesSchema.safeParse({ categoryIds: formData.getAll("categoryId").filter((value): value is string => typeof value === "string") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues) };
  try {
    await updateStoreCategories(ctx, parsed.data.categoryIds, await getRequestMeta());
  } catch (error) {
    if (error instanceof ForbiddenError) return { error: "Você não tem permissão para alterar as categorias." };
    if (error instanceof ConflictError || error instanceof NotFoundError) return { error: error.message };
    console.error("updateStoreCategoriesAction falhou", error);
    return { error: "Não foi possível salvar as categorias. Tente novamente." };
  }
  revalidatePath("/loja/categorias");
  revalidatePath("/loja/produtos");
  revalidatePath("/marketplace");
  return { ok: true };
}

export async function reviewStoreAction(_prev: StoreActionState, formData: FormData): Promise<StoreActionState> {
  const ctx = await requireScope("platform");
  const parsed = storeReviewSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues) };
  try {
    await reviewStore(ctx, parsed.data.storeId, parsed.data.status, await getRequestMeta());
  } catch (error) {
    if (error instanceof ForbiddenError) return { error: "Você não tem permissão para aprovar lojas." };
    if (error instanceof NotFoundError) return { error: error.message };
    console.error("reviewStoreAction falhou", error);
    return { error: "Não foi possível alterar a situação da loja." };
  }
  revalidatePath("/admin/lojas");
  revalidatePath("/marketplace");
  return { ok: true };
}
