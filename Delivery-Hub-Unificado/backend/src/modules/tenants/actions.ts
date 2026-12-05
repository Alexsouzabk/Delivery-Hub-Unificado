"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { ConflictError, ForbiddenError } from "@/lib/errors";
import { requireScope } from "@/modules/auth/context";
import { createTenantSchema } from "./schemas";
import { createTenantWithStore } from "./service";

export interface CreateTenantState {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
}

export async function createTenantAction(_prev: CreateTenantState, formData: FormData): Promise<CreateTenantState> {
  const ctx = await requireScope("platform");

  const parsed = createTenantSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { fieldErrors };
  }

  const h = await headers();
  const meta = { ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || null, userAgent: h.get("user-agent") };

  try {
    await createTenantWithStore(ctx, parsed.data, meta);
  } catch (err) {
    if (err instanceof ConflictError) return { error: err.message };
    if (err instanceof ForbiddenError) return { error: "Você não tem permissão para esta ação." };
    console.error("createTenantAction falhou", err);
    return { error: "Não foi possível criar a conta. Tente novamente." };
  }
  revalidatePath("/admin/lojas");
  revalidatePath("/admin");
  return { ok: true };
}
