import { describe, expect, it, vi } from "vitest";
import { runChecks, type ChecksInput } from "./checks";
import { requestStore } from "./index";
import { limitKeys } from "./keys";
import { createMemoryStore } from "./memory";
import type { LimitStore } from "./store";

const keys = limitKeys("test-shop");
const NOW = new Date("2026-11-29T12:00:00Z");
const LIMITS = { ipBurstPerMinute: 8, ipPerDay: 40, globalPerDay: 150, maxUserMessagesPerSession: 20 };

const input = (store: LimitStore, overrides: Partial<ChecksInput> = {}): ChecksInput => ({
  store,
  keys,
  ip: "ip-a",
  session: "session-a",
  limits: LIMITS,
  budget: { dailyUsd: 0.5, monthlyUsd: 4.5 },
  now: NOW,
  ...overrides,
});

describe("runChecks", () => {
  it("passes and lists what it counted", async () => {
    const store = createMemoryStore();
    expect(await runChecks(input(store))).toEqual({
      kind: "ok",
      counted: [keys.ipDay("ip-a"), keys.session("session-a"), keys.globalDay(NOW)],
    });
  });

  it("4: the burst limit comes first and counts nothing else", async () => {
    const store = createMemoryStore();
    const limits = { ...LIMITS, ipBurstPerMinute: 2, maxUserMessagesPerSession: 1 };
    await runChecks(input(store, { limits }));
    await runChecks(input(store, { limits, session: "session-b" }));
    // The third request breaks both the burst and the session cap: burst wins.
    const outcome = await runChecks(input(store, { limits }));
    expect(outcome).toMatchObject({ kind: "reject", limit: "rate", status: 429, body: { reason: "rate" } });
    expect(outcome.kind === "reject" && outcome.retryAfter).toBeGreaterThan(0);
    expect(await store.increment(keys.ipDay("ip-a"), 60)).toBe(3); // 2 counted before, none by the refused one
  });

  it("5: the IP-day limit gives a retryAfter and period day", async () => {
    const store = createMemoryStore();
    const limits = { ...LIMITS, ipPerDay: 2 };
    await runChecks(input(store, { limits, session: "s1" }));
    await runChecks(input(store, { limits, session: "s2" }));
    const outcome = await runChecks(input(store, { limits, session: "s3" }));
    expect(outcome).toMatchObject({ kind: "reject", limit: "daily", body: { reason: "rate", period: "day" } });
    expect(outcome.kind === "reject" && outcome.retryAfter).toBeGreaterThan(23 * 3600);
    expect(await store.increment(keys.session("s3"), 60)).toBe(1); // the session wasn't kept counted
    expect(await store.increment(keys.globalDay(NOW), 60)).toBe(3); // nor the global day
  });

  it("6: the session cap holds for the same session from any IP, and gives the IP-day count back", async () => {
    const store = createMemoryStore();
    const limits = { ...LIMITS, maxUserMessagesPerSession: 2 };
    await runChecks(input(store, { limits, ip: "ip-1" }));
    await runChecks(input(store, { limits, ip: "ip-2" }));
    expect(await runChecks(input(store, { limits, ip: "ip-3" }))).toMatchObject({
      kind: "reject",
      limit: "session",
      body: { reason: "session" },
    });
    expect(await store.increment(keys.ipDay("ip-3"), 60)).toBe(1); // given back
    // A new session (cleared cookies) passes again.
    expect((await runChecks(input(store, { limits, ip: "ip-3", session: "session-b" }))).kind).toBe("ok");
  });

  it("7: the global day cap turns into budget, keeping the visitor's own counts", async () => {
    const store = createMemoryStore();
    const limits = { ...LIMITS, globalPerDay: 1 };
    await runChecks(input(store, { limits, ip: "ip-1", session: "s1" }));
    expect(await runChecks(input(store, { limits, ip: "ip-2", session: "s2" }))).toEqual({
      kind: "budget",
      limit: "global",
      counted: [keys.ipDay("ip-2"), keys.session("s2")],
    });
  });

  it("8: the spend guard turns into budget and gives the global count back", async () => {
    const store = createMemoryStore();
    await store.addFloat(keys.spendDay(NOW), 0.5, 3600);
    expect(await runChecks(input(store))).toEqual({
      kind: "budget",
      limit: "spend",
      counted: [keys.ipDay("ip-a"), keys.session("session-a")],
    });
    expect(await store.increment(keys.globalDay(NOW), 60)).toBe(1);
  });

  it("8: the monthly total blocks too", async () => {
    const store = createMemoryStore();
    await store.addFloat(keys.spendMonth(NOW), 4.5, 3600);
    expect(await runChecks(input(store))).toMatchObject({ kind: "budget", limit: "spend" });
  });

  it("eval bypass skips 4 to 7 and is never blocked by spend", async () => {
    const store = createMemoryStore();
    await store.addFloat(keys.spendDay(NOW), 99, 3600);
    const limits = { ...LIMITS, ipBurstPerMinute: 0, ipPerDay: 0, globalPerDay: 0, maxUserMessagesPerSession: 0 };
    expect(await runChecks(input(store, { limits, evalBypass: true }))).toEqual({ kind: "ok", counted: [] });
  });
});

describe("requestStore", () => {
  const broken: LimitStore = {
    kind: "upstash",
    window: () => Promise.reject(new Error("down")),
    increment: () => Promise.reject(new Error("down")),
    decrement: () => Promise.reject(new Error("down")),
    ttl: () => Promise.reject(new Error("down")),
    addFloat: () => Promise.reject(new Error("down")),
    getFloat: () => Promise.reject(new Error("down")),
  };

  it("falls back to memory call by call, warns, and says so in its label", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const memory = createMemoryStore();
    const store = requestStore(broken, memory);
    expect(store.label()).toBe("upstash");
    expect(await runChecks(input(store))).toMatchObject({ kind: "ok" });
    expect(store.label()).toBe("upstash+memory");
    expect(await memory.increment(keys.ipDay("ip-a"), 60)).toBe(2);
    expect(warn).toHaveBeenCalledTimes(1); // at most once a minute
    warn.mockRestore();
  });

  it("labels a memory-only setup as memory", () => {
    const memory = createMemoryStore();
    expect(requestStore(memory, memory).label()).toBe("memory");
  });
});
