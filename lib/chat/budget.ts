import "server-only";

import { TTL, type LimitKeys } from "./limits/keys";
import type { LimitStore } from "./limits/store";
import type { TurnUsage } from "./protocol";

/**
 * The spend guard (Tech.md 8.1). Each turn's estimated cost is added to a
 * daily and a monthly total (UTC). Before a model call, if either total has
 * reached its limit, no call is made. It acts before the $5 Console cap does.
 */

export type Pricing = {
  inputPerMTok: number;
  outputPerMTok: number;
  cacheWritePerMTok: number;
  cacheReadPerMTok: number;
};

export type Budget = { dailyUsd: number; monthlyUsd: number };

/** Estimated cost in USD from `chat.pricing` (USD per million tokens), rounded to a millionth of a dollar. */
export function costOf(usage: Omit<TurnUsage, "costUsd" | "calls">, price: Pricing): number {
  const cost =
    (usage.inputTokens * price.inputPerMTok +
      usage.outputTokens * price.outputPerMTok +
      usage.cacheWriteTokens * price.cacheWritePerMTok +
      usage.cacheReadTokens * price.cacheReadPerMTok) /
    1_000_000;
  return Math.round(cost * 1_000_000) / 1_000_000;
}

export type SpendTotals = { dayUsd: number; monthUsd: number };

export async function readSpend(store: LimitStore, keys: LimitKeys, now: Date): Promise<SpendTotals> {
  const [dayUsd, monthUsd] = await Promise.all([
    store.getFloat(keys.spendDay(now)),
    store.getFloat(keys.spendMonth(now)),
  ]);
  return { dayUsd, monthUsd };
}

export function isOverBudget(spend: SpendTotals, budget: Budget): boolean {
  return spend.dayUsd >= budget.dailyUsd || spend.monthUsd >= budget.monthlyUsd;
}

/** Adds a turn's cost to today's and this month's totals. Nothing to add for a free turn. */
export async function recordSpend(store: LimitStore, keys: LimitKeys, costUsd: number, now: Date): Promise<void> {
  if (!(costUsd > 0)) return;
  await Promise.all([
    store.addFloat(keys.spendDay(now), costUsd, TTL.spendDay),
    store.addFloat(keys.spendMonth(now), costUsd, TTL.spendMonth),
  ]);
}
