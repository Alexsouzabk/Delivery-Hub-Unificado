"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireScope } from "@/modules/auth/context";
import { getRequestMeta } from "@/modules/audit/request";
import { updatePlatformCourierRates } from "./settings";

const schema = z.object({
  normalCourierPerKm: z.string().regex(/^\d{1,3}(?:\.\d{1,2})?$/),
  rainyCourierPerKm: z.string().regex(/^\d{1,3}(?:\.\d{1,2})?$/),
});

export interface PlatformSettingsActionState {
  ok?: boolean;
  error?: string;
  message?: string;
}

export async function updatePlatformSettingsAction(_prev: PlatformSettingsActionState, formData: FormData): Promise<PlatformSettingsActionState> {
  const ctx = await requireScope("platform");
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Informe duas tarifas válidas." };
  try {
    await updatePlatformCourierRates(ctx, parsed.data, await getRequestMeta());
    revalidatePath("/admin/configuracoes");
    revalidatePath("/loja/motoboys");
    revalidatePath("/motoboy");
    return { ok: true, message: "Tarifas de corrida atualizadas." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Não foi possível atualizar as tarifas." };
  }
}
