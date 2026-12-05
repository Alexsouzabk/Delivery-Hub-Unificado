import "server-only";
import Redis from "ioredis";
import { env } from "@/lib/env";

const globalForRedis = globalThis as unknown as { redis?: Redis };

// Falha rápida quando o Redis está fora: sem fila offline e sem reconexão infinita por comando.
export const redis =
  globalForRedis.redis ??
  new Redis(env.REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 1, enableOfflineQueue: false });

if (env.NODE_ENV !== "production") globalForRedis.redis = redis;

let connecting: Promise<void> | undefined;

/** Conecta sob demanda, uma única vez, mesmo com chamadas concorrentes. */
export async function ensureRedis(): Promise<Redis> {
  if (redis.status === "ready") return redis;
  connecting ??= (async () => {
    if (redis.status === "wait" || redis.status === "end") {
      await redis.connect();
    } else if (redis.status !== "ready") {
      await new Promise<void>((resolve, reject) => {
        redis.once("ready", () => resolve());
        redis.once("error", reject);
      });
    }
  })().finally(() => {
    connecting = undefined;
  });
  await connecting;
  return redis;
}
