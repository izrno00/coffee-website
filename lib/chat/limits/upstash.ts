import "server-only";

import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import type { LimitStore } from "./store";

/**
 * Upstash adapter: limits shared by every server instance (Tech.md 8.3).
 * Sliding windows come from `@upstash/ratelimit` (analytics off, so there is
 * no pending promise to await); counters and spend are plain INCR and
 * INCRBYFLOAT with a TTL set on first write. Every call either resolves or
 * throws within about 2 s, so the caller can fall back to memory.
 */

/** Ratelimit allows a request when Redis is slower than this; we treat that as a failure instead. */
const TIMEOUT_MS = 2000;

/** Takes 1 from a counter only if it still exists, so an expired key is never recreated without a TTL. */
const DECREMENT_IF_EXISTS = `if redis.call("EXISTS", KEYS[1]) == 1 then
  local value = redis.call("DECR", KEYS[1])
  if value < 0 then redis.call("SET", KEYS[1], 0, "KEEPTTL") end
end
return 0`;

export function hasUpstashEnv(): boolean {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

export function createUpstashStore(redis: Redis = defaultRedis()): LimitStore {
  const limiters = new Map<string, Ratelimit>();

  const limiter = (key: string, limit: number, windowSec: number) => {
    // The key's last segment is the identifier; the rest becomes the Ratelimit prefix.
    const split = key.lastIndexOf(":");
    const prefix = key.slice(0, split);
    const id = `${prefix}|${limit}|${windowSec}`;
    let instance = limiters.get(id);
    if (!instance) {
      instance = new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(limit, `${windowSec} s`),
        prefix,
        analytics: false,
        timeout: TIMEOUT_MS,
        // Created once per instance, so a blocked identifier is refused without a Redis call.
        ephemeralCache: new Map(),
      });
      limiters.set(id, instance);
    }
    return { instance, identifier: key.slice(split + 1) };
  };

  return {
    kind: "upstash",

    async window(key, limit, windowSec) {
      const { instance, identifier } = limiter(key, limit, windowSec);
      const result = await instance.limit(identifier);
      if (result.reason === "timeout") throw new Error("Upstash ratelimit timed out");
      // `reset` is the end of the current fixed window. Right at that edge the previous window
      // still weighs about 1, so a retry could fail again; one second later it no longer can.
      return {
        ok: result.success,
        retryAfterSec: result.success ? 0 : Math.max(1, Math.ceil((result.reset - Date.now()) / 1000) + 1),
      };
    },

    async increment(key, ttlSec) {
      const [count] = await redis.multi().incr(key).expire(key, ttlSec, "NX").exec<[number, number]>();
      return Number(count);
    },

    async decrement(key) {
      await redis.eval(DECREMENT_IF_EXISTS, [key], []);
    },

    async ttl(key) {
      return Math.max(0, Number(await redis.ttl(key)));
    },

    async addFloat(key, amount, ttlSec) {
      const [total] = await redis
        .multi()
        .incrbyfloat(key, amount)
        .expire(key, ttlSec, "NX")
        .exec<[number | string, number]>();
      return Number(total);
    },

    async getFloat(key) {
      const value = await redis.get<number | string>(key);
      return value === null ? 0 : Number(value) || 0;
    },
  };
}

function defaultRedis() {
  return Redis.fromEnv({
    // A slow or failing Redis must not hold the chat up: one quick retry, then fall back to memory.
    retry: { retries: 1, backoff: () => 100 },
    signal: () => AbortSignal.timeout(TIMEOUT_MS),
    enableTelemetry: false,
  });
}
