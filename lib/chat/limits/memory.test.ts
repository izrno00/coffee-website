import { describe, expect, it } from "vitest";
import { createMemoryStore } from "./memory";

const clock = (start = 1_000_000) => {
  const time = { now: start };
  return { time, now: () => time.now };
};

describe("memory store: windows", () => {
  it("allows `limit` hits per window, then gives the wait until the oldest hit leaves", async () => {
    const { time, now } = clock();
    const store = createMemoryStore({ now });
    for (let i = 0; i < 8; i++) {
      expect(await store.window("ip", 8, 60)).toEqual({ ok: true, retryAfterSec: 0 });
      time.now += 1000;
    }
    // 8 hits at t+0..t+7 s; at t+8 s the first leaves at t+60 s, so 52 s to wait.
    expect(await store.window("ip", 8, 60)).toEqual({ ok: false, retryAfterSec: 52 });
    expect((await store.window("other", 8, 60)).ok).toBe(true);
  });

  it("slides: a denied hit isn't counted, and the window frees up hit by hit", async () => {
    const { time, now } = clock();
    const store = createMemoryStore({ now });
    await store.window("ip", 2, 10);
    time.now += 5000;
    await store.window("ip", 2, 10);
    expect((await store.window("ip", 2, 10)).ok).toBe(false);
    time.now += 5000; // the first hit has left
    expect((await store.window("ip", 2, 10)).ok).toBe(true);
    expect((await store.window("ip", 2, 10)).ok).toBe(false);
  });
});

describe("memory store: counters", () => {
  it("counts up, sets the TTL on the first increment only, and expires", async () => {
    const { time, now } = clock();
    const store = createMemoryStore({ now });
    expect(await store.increment("k", 100)).toBe(1);
    time.now += 40_000;
    expect(await store.increment("k", 100)).toBe(2);
    expect(await store.ttl("k")).toBe(60); // still counting from the first increment
    time.now += 60_000;
    expect(await store.ttl("k")).toBe(0);
    expect(await store.increment("k", 100)).toBe(1);
  });

  it("decrements an existing counter, never below 0, and never creates one", async () => {
    const store = createMemoryStore();
    await store.increment("k", 100);
    await store.decrement("k");
    await store.decrement("k");
    expect(await store.increment("k", 100)).toBe(1);
    await store.decrement("missing");
    expect(await store.ttl("missing")).toBe(0);
  });
});

describe("memory store: floats", () => {
  it("adds and reads totals with a TTL", async () => {
    const { time, now } = clock();
    const store = createMemoryStore({ now });
    expect(await store.getFloat("spend")).toBe(0);
    await store.addFloat("spend", 0.0042, 3600);
    expect(await store.addFloat("spend", 0.001, 3600)).toBeCloseTo(0.0052);
    expect(await store.getFloat("spend")).toBeCloseTo(0.0052);
    time.now += 3600_000;
    expect(await store.getFloat("spend")).toBe(0);
  });
});

describe("memory store: bounded memory", () => {
  it("sweeps expired counters and idle windows once a minute", async () => {
    const { time, now } = clock();
    const store = createMemoryStore({ now });
    await store.increment("a", 30);
    await store.window("b", 5, 30);
    expect(store.size()).toBe(2);
    time.now += 61_000;
    await store.increment("c", 30); // triggers the sweep
    expect(store.size()).toBe(1);
  });

  it("drops the oldest keys past the cap", async () => {
    const store = createMemoryStore({ maxKeys: 3 });
    for (const key of ["a", "b", "c", "d"]) await store.increment(key, 100);
    expect(store.size()).toBe(3);
    expect(await store.ttl("a")).toBe(0);
    expect(await store.ttl("d")).toBeGreaterThan(0);
  });
});
