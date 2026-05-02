import Redis from "ioredis";

const globalForRedis = globalThis as unknown as { redis?: Redis };

function makeRedis() {
  const url = process.env.REDIS_URL || "redis://localhost:6379";
  const client = new Redis(url, {
    maxRetriesPerRequest: 2,
    lazyConnect: false,
    enableOfflineQueue: true,
  });
  client.on("error", (e) => {
    if (process.env.NODE_ENV === "development") {
      // Only log once per minute to avoid spam if Redis is down.
      console.error("[redis]", e.message);
    }
  });
  return client;
}

export const redis: Redis = globalForRedis.redis ?? makeRedis();
if (process.env.NODE_ENV !== "production") globalForRedis.redis = redis;

// Safe wrapper: degrades gracefully if Redis is unavailable.
export async function safeRedis<T>(fn: (r: Redis) => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn(redis);
  } catch {
    return fallback;
  }
}
