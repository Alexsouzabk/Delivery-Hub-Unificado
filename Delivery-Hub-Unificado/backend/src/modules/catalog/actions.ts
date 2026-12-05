"use server";

import { revalidatePath } from "next/cache";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { requireScope } from "@/modules/auth/context";
import { getRequestMeta } from "@/modules/audit/request";
import { productSchema } from "./schemas";
import { deleteProduct, saveProduct } from "./service";

export interface ProductActionState {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
}

export async function saveProductAction(_prev: ProductActionState, formData: FormData): Promise<ProductActionState> {
  const ctx = await requireScope("tenant");
  const parsed = productSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { fieldErrors };
  }
  try {
    await saveProduct(ctx, parsed.data, await getRequestMeta());
  } catch (error) {
    if (error instanceof ForbiddenError) return { error: "Você não tem permissão para gerenciar produtos." };
    if (error instanceof ConflictError || error instanceof NotFoundError) return { error: error.message };
    console.error("saveProductAction falhou", error);
    return { error: "Não foi possível salvar o produto. Tente novamente." };
  }
  revalidatePath("/loja/produtos");
  revalidatePath("/marketplace");
  return { ok: true };
}

export async function deleteProductAction(_prev: ProductActionState, formData: FormData): Promise<ProductActionState> {
  const ctx = await requireScope("tenant");
  const productId = formData.get("productId");
  if (typeof productId !== "string" || !/^[0-9a-f-]{36}$/i.test(productId)) return { error: "Identificador de produto inválido." };
  try {
    await deleteProduct(ctx, productId, await getRequestMeta());
  } catch (error) {
    if (error instanceof ForbiddenError || error instanceof NotFoundError || error instanceof ConflictError) {
      return { error: error.message };
    }
    console.error("deleteProductAction falhou", error);
    return { error: "Não foi possível excluir o produto." };
  }
  revalidatePath("/loja/produtos");
  revalidatePath("/marketplace");
  return { ok: true };
}
