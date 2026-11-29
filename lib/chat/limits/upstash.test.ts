import type { Redis } from "@upstash/redis";
import { describe, expect, it } from "vitest";
import { createUpstashStore } from "./upstash";

/**
 * The counter commands against a recording fake. The sliding window is
 * `@upstash/ratelimit`'s own Lua script, so it was checked against a real
 * database instead (two `next start` processes sharing limits, C5 report).
 */
function fakeRedis(results: Record<string, unknown>) {
  const calls: unknown[][] = [];
  const multi = () => {
    const queued: unknown[][] = [];
    const chain = {
      incr: (key: string) => (queued.push(["incr", key]), chain),
      incrbyfloat: (key: string, amount: number) => (queued.push(["incrbyfloat", key, amount]), chain),
      expire: (key: string, ttl: number, option?: string) => (queued.push(["expire", key, ttl, option]), chain),
      exec: async () => {
        calls.push(["multi", ...queued]);
        return queued.map(([command]) => results[command as string]);
      },
    };
    return chain;
  };
  const redis = {
    multi,
    eval: async (...args: unknown[]) => (calls.push(["eval", ...args.slice(1)]), 0),
    ttl: async (key: string) => (calls.push(["ttl", key]), results.ttl),
    get: async (key: string) => (calls.push(["get", key]), results.get),
  };
  return { redis: redis as unknown as Redis, calls };
}

describe("upstash store", () => {
  it("increments with INCR and EXPIRE NX in one transaction", async () => {
    const { redis, calls } = fakeRedis({ incr: 3, expire: 0 });
    expect(await createUpstashStore(redis).increment("bb:x:ip:abc", 86400)).toBe(3);
    expect(calls).toEqual([["multi", ["incr", "bb:x:ip:abc"], ["expire", "bb:x:ip:abc", 86400, "NX"]]]);
  });

  it("adds spend with INCRBYFLOAT and EXPIRE NX, and reads it back as a number", async () => {
    const { redis, calls } = fakeRedis({ incrbyfloat: "0.0123", expire: 1, get: "0.0123" });
    const store = createUpstashStore(redis);
    expect(await store.addFloat("bb:x:spend:day:2026-11-29", 0.0123, 172800)).toBe(0.0123);
    expect(await store.getFloat("bb:x:spend:day:2026-11-29")).toBe(0.0123);
    expect(calls[0]).toEqual([
      "multi",
      ["incrbyfloat", "bb:x:spend:day:2026-11-29", 0.0123],
      ["expire", "bb:x:spend:day:2026-11-29", 172800, "NX"],
    ]);
  });

  it("reads a missing total as 0 and a missing key's TTL as 0", async () => {
    const { redis } = fakeRedis({ get: null, ttl: -2 });
    const store = createUpstashStore(redis);
    expect(await store.getFloat("k")).toBe(0);
    expect(await store.ttl("k")).toBe(0);
  });

  it("decrements through a script that never recreates an expired key", async () => {
    const { redis, calls } = fakeRedis({});
    await createUpstashStore(redis).decrement("bb:x:session:abc");
    expect(calls).toEqual([["eval", ["bb:x:session:abc"], []]]);
  });
});
