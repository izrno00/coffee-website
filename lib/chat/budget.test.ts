import { describe, expect, it } from "vitest";
import { costOf, isOverBudget, readSpend, recordSpend } from "./budget";
import { limitKeys } from "./limits/keys";
import { createMemoryStore } from "./limits/memory";

const PRICING = { inputPerMTok: 2, outputPerMTok: 10, cacheWritePerMTok: 2.5, cacheReadPerMTok: 0.1 };
const keys = limitKeys("test-shop");

describe("costOf", () => {
  it("prices each token kind per million", () => {
    expect(costOf({ inputTokens: 1_000_000, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }, PRICING)).toBe(2);
    expect(costOf({ inputTokens: 0, outputTokens: 1_000_000, cacheReadTokens: 0, cacheWriteTokens: 0 }, PRICING)).toBe(10);
    expect(costOf({ inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 1_000_000 }, PRICING)).toBe(2.5);
    expect(costOf({ inputTokens: 0, outputTokens: 0, cacheReadTokens: 1_000_000, cacheWriteTokens: 0 }, PRICING)).toBe(0.1);
  });

  it("matches the Tech.md 8.6 sample turn", () => {
    // 412 in, 236 out, 10,950 cache read: 0.000824 + 0.00236 + 0.001095 = 0.004279
    expect(costOf({ inputTokens: 412, outputTokens: 236, cacheReadTokens: 10_950, cacheWriteTokens: 0 }, PRICING)).toBe(0.004279);
  });
});

describe("spend guard", () => {
  const budget = { dailyUsd: 0.5, monthlyUsd: 4.5 };

  it("blocks at or over either limit", () => {
    expect(isOverBudget({ dayUsd: 0.49, monthUsd: 4.49 }, budget)).toBe(false);
    expect(isOverBudget({ dayUsd: 0.5, monthUsd: 1 }, budget)).toBe(true);
    expect(isOverBudget({ dayUsd: 0.1, monthUsd: 4.5 }, budget)).toBe(true);
  });

  it("adds to today's and this month's totals, by UTC date", async () => {
    const store = createMemoryStore();
    const lateUtc = new Date("2026-11-30T23:59:00Z");
    await recordSpend(store, keys, 0.25, lateUtc);
    await recordSpend(store, keys, 0.25, lateUtc);
    expect(await readSpend(store, keys, lateUtc)).toEqual({ dayUsd: 0.5, monthUsd: 0.5 });

    const nextDay = new Date("2026-12-01T00:01:00Z");
    await recordSpend(store, keys, 0.1, nextDay);
    expect(await readSpend(store, keys, nextDay)).toEqual({ dayUsd: 0.1, monthUsd: 0.1 });
    expect(keys.spendDay(lateUtc)).toBe("bb:test-shop:spend:day:2026-11-30");
    expect(keys.spendMonth(nextDay)).toBe("bb:test-shop:spend:month:2026-12");
  });

  it("records nothing for a free turn", async () => {
    const store = createMemoryStore();
    await recordSpend(store, keys, 0, new Date());
    expect(store.size()).toBe(0);
  });
});
