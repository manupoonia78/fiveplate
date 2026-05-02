import { redis } from "./redis";

export async function rateLimit(key: string, limit: number, windowSec: number) {
  try {
    const k = `rl:${key}`;
    const n = await redis.incr(k);
    if (n === 1) await redis.expire(k, windowSec);
    return { ok: n <= limit, remaining: Math.max(0, limit - n), count: n };
  } catch {
    // If Redis is unavailable, fail open.
    return { ok: true, remaining: limit, count: 0 };
  }
}
