import "server-only";
import { eq } from "drizzle-orm";
import { withRls } from "@/db";
import { platformSettings } from "@/db/schema";
import { requirePermission, requirePlatform, type AuthContext } from "@/lib/permissions";
import { rlsFromContext } from "@/modules/auth/context";
import { recordAudit, type RequestMeta } from "@/modules/audit/service";

export async function getPlatformSettings(ctx: AuthContext) {
  requirePlatform(ctx);
  requirePermission(ctx, "subscriptions:manage");
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [settings] = await tx.select().from(platformSettings).limit(1);
    return settings ?? {
      id: "",
      normalCourierPerKm: "3.00",
      rainyCourierPerKm: "6.00",
      updatedAt: new Date(),
    };
  });
}

export async function updatePlatformCourierRates(
  ctx: AuthContext,
  input: { normalCourierPerKm: string; rainyCourierPerKm: string },
  meta: RequestMeta,
) {
  requirePlatform(ctx);
  requirePermission(ctx, "subscriptions:manage");
  const normal = Number(input.normalCourierPerKm);
  const rainy = Number(input.rainyCourierPerKm);
  if (!Number.isFinite(normal) || !Number.isFinite(rainy) || normal <= 0 || rainy < normal) {
    throw new Error("A tarifa de chuva deve ser maior ou igual à tarifa normal.");
  }
  return withRls(rlsFromContext(ctx), async (tx) => {
    const [existing] = await tx.select({ id: platformSettings.id }).from(platformSettings).limit(1);
    const [saved] = existing
      ? await tx.update(platformSettings).set({
          normalCourierPerKm: input.normalCourierPerKm,
          rainyCourierPerKm: input.rainyCourierPerKm,
          updatedAt: new Date(),
        }).where(eq(platformSettings.id, existing.id)).returning()
      : await tx.insert(platformSettings).values({
          normalCourierPerKm: input.normalCourierPerKm,
          rainyCourierPerKm: input.rainyCourierPerKm,
        }).returning();
    if (!saved) throw new Error("Falha ao salvar as tarifas da plataforma.");
    await recordAudit(tx, {
      action: "platform.courier_rates.updated",
      entityType: "platform_settings",
      entityId: saved.id,
      actorUserId: ctx.userId,
      metadata: { normalCourierPerKm: input.normalCourierPerKm, rainyCourierPerKm: input.rainyCourierPerKm },
      meta,
    });
    return saved;
  });
}
