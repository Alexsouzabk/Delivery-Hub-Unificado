import "server-only";
import { ensureRedis } from "@/lib/redis";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const SCRIPT = `
local c = redis.call('INCR', KEYS[1])
if c == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return {c, redis.call('TTL', KEYS[1])}
`;

/**
 * Janela fixa por chave. Se o Redis estiver indisponível, lança erro (fail closed):
 * quem chama deve negar a operação sensível em vez de liberar sem limite.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
  const redis = await ensureRedis();
  const [count, ttl] = (await redis.eval(SCRIPT, 1, `rl:${key}`, windowSeconds)) as [number, number];
  return {
    allowed: count <= limit,
    remaining: Math.max(0, limit - count),
    retryAfterSeconds: ttl > 0 ? ttl : windowSeconds,
  };
}
