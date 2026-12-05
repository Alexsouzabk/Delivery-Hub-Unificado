import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { ensureRedis } from "@/lib/redis";

export const dynamic = "force-dynamic";

// Somente estado (ok/falha). Nenhum detalhe de infraestrutura é exposto.
export async function GET() {
  const checks = { database: false, redis: false };
  try {
    await db.execute(sql`select 1`);
    checks.database = true;
  } catch {}
  try {
    checks.redis = (await (await ensureRedis()).ping()) === "PONG";
  } catch {}
  const ok = checks.database && checks.redis;
  return NextResponse.json({ status: ok ? "ok" : "degraded", ...checks }, { status: ok ? 200 : 503 });
}
