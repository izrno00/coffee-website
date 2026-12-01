import "server-only";

import type { LimitStore } from "./store";

/**
 * In-memory adapter: used without Upstash, and for a request whose Upstash
 * call failed. Per server instance, so on serverless it's best effort only.
 * Expired entries are swept once a minute and the number of keys is capped,
 * so memory stays bounded.
 */

type Entry = { value: number; expiresAt: number };

export type MemoryStoreOptions = {
  now?: () => number;
  /** Most keys kept per map; the oldest are dropped first. */
  maxKeys?: number;
};

const SWEEP_MS = 60_000;

export function createMemoryStore({ now = Date.now, maxKeys = 10_000 }: MemoryStoreOptions = {}): LimitStore & {
  size(): number;
} {
  const values = new Map<string, Entry>();
  /** Hit timestamps per key, oldest first, with the key's window length. */
  const windows = new Map<string, { hits: number[]; windowMs: number }>();
  let lastSweep = now();

  const sweep = (at: number) => {
    if (at - lastSweep < SWEEP_MS) return;
    lastSweep = at;
    for (const [key, entry] of values) if (entry.expiresAt <= at) values.delete(key);
    for (const [key, entry] of windows) {
      if (!entry.hits.length || entry.hits[entry.hits.length - 1] <= at - entry.windowMs) windows.delete(key);
    }
  };

  /** Map order is insertion order, so the first keys are the oldest. */
  const cap = (map: Map<string, unknown>) => {
    while (map.size > maxKeys) map.delete(map.keys().next().value!);
  };

  const live = (key: string, at: number) => {
    const entry = values.get(key);
    if (entry && entry.expiresAt <= at) {
      values.delete(key);
      return undefined;
    }
    return entry;
  };

  const add = (key: string, amount: number, ttlSec: number) => {
    const at = now();
    sweep(at);
    const entry = live(key, at);
    if (entry) {
      entry.value += amount;
      return entry.value;
    }
    values.set(key, { value: amount, expiresAt: at + ttlSec * 1000 });
    cap(values);
    return amount;
  };

  return {
    kind: "memory",

    async window(key, limit, windowSec) {
      const at = now();
      sweep(at);
      const windowMs = windowSec * 1000;
      const entry = windows.get(key) ?? { hits: [], windowMs };
      entry.windowMs = windowMs;
      while (entry.hits.length && entry.hits[0] <= at - windowMs) entry.hits.shift();

      if (entry.hits.length >= limit) {
        windows.set(key, entry);
        return { ok: false, retryAfterSec: Math.max(1, Math.ceil((entry.hits[0] + windowMs - at) / 1000)) };
      }
      entry.hits.push(at);
      windows.delete(key); // Re-insert, so the map keeps the least recently used keys first.
      windows.set(key, entry);
      cap(windows);
      return { ok: true, retryAfterSec: 0 };
    },

    async increment(key, ttlSec) {
      return add(key, 1, ttlSec);
    },

    async decrement(key) {
      const entry = live(key, now());
      if (entry) entry.value = Math.max(0, entry.value - 1);
    },

    async ttl(key) {
      const at = now();
      const entry = live(key, at);
      return entry ? Math.max(1, Math.ceil((entry.expiresAt - at) / 1000)) : 0;
    },

    async addFloat(key, amount, ttlSec) {
      return add(key, amount, ttlSec);
    },

    async getFloat(key) {
      return live(key, now())?.value ?? 0;
    },

    size: () => values.size + windows.size,
  };
}
