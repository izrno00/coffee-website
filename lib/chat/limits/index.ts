import "server-only";

import { createMemoryStore } from "./memory";
import type { LimitStore } from "./store";
import { createUpstashStore, hasUpstashEnv } from "./upstash";

export type { LimitStore } from "./store";
export { checkRequest, type LimitFailure, type RequestLimits } from "./request";
export { runChecks, type CheckOutcome, type ChecksInput, type LimitValues } from "./checks";
export { limitKeys, TTL, utcDay, utcMonth, type LimitKeys } from "./keys";

/**
 * Picks the store once per server instance and says which one is active.
 * Every request gets a fail-open view: when an Upstash call errors, that
 * call goes to the in-memory store instead and a warning is logged (the
 * Console spend cap is the backstop).
 */

let primary: LimitStore | undefined;
const memory = createMemoryStore();

function primaryStore(): LimitStore {
  if (primary) return primary;
  if (hasUpstashEnv()) {
    primary = createUpstashStore();
    console.info("[chat] limits: upstash (shared across instances)");
  } else {
    primary = memory;
    if (process.env.NODE_ENV === "production") {
      // Owner, C5 Q4: keep the chat running, but this must be fixed (C8 deploy checklist).
      console.error("[chat] limits: memory. UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are missing, limits are per instance only");
    } else {
      console.info("[chat] limits: memory (no Upstash env; best effort, per process)");
    }
  }
  return primary;
}

export type RequestStore = LimitStore & {
  /** "upstash", "memory", or "upstash+memory" when some calls fell back. */
  label(): string;
};

let lastWarnAt = 0;

/** A per-request view of the store that falls back to memory call by call. */
export function requestStore(base: LimitStore = primaryStore(), fallback: LimitStore = memory): RequestStore {
  if (base === fallback) return Object.assign(Object.create(base) as LimitStore, { label: () => base.kind });

  let fellBack = false;
  const guard =
    <A extends unknown[], R>(name: keyof LimitStore, call: (store: LimitStore, ...args: A) => Promise<R>) =>
    async (...args: A): Promise<R> => {
      try {
        return await call(base, ...args);
      } catch (error) {
        fellBack = true;
        // One warning a minute at most, so an outage doesn't flood the logs.
        if (Date.now() - lastWarnAt > 60_000) {
          lastWarnAt = Date.now();
          const reason = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
          console.warn(`[chat] limits: ${base.kind} ${String(name)} failed, using memory for this request (${reason})`);
        }
        return call(fallback, ...args);
      }
    };

  return {
    kind: base.kind,
    window: guard("window", (s, key: string, limit: number, windowSec: number) => s.window(key, limit, windowSec)),
    increment: guard("increment", (s, key: string, ttlSec: number) => s.increment(key, ttlSec)),
    decrement: guard("decrement", (s, key: string) => s.decrement(key)),
    ttl: guard("ttl", (s, key: string) => s.ttl(key)),
    addFloat: guard("addFloat", (s, key: string, amount: number, ttlSec: number) => s.addFloat(key, amount, ttlSec)),
    getFloat: guard("getFloat", (s, key: string) => s.getFloat(key)),
    label: () => (fellBack ? `${base.kind}+memory` : base.kind),
  };
}
