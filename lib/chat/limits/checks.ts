import "server-only";

import { isOverBudget, readSpend, type Budget } from "../budget";
import type { ChatErrorBody } from "../protocol";
import { TTL, type LimitKeys } from "./keys";
import type { LimitStore } from "./store";

/**
 * Checks 4 to 8 of Tech.md 8.3, in order, all before the model is called.
 * The first failure wins, and a failed check leaves nothing counted.
 *
 *   4 IP burst    -> 429 rate (+ retryAfter)
 *   5 IP per day  -> 429 rate, period "day" (+ retryAfter)
 *   6 session cap -> 429 session
 *   7 global day  -> budget: no model call (owner, C5 Q6; quick answers mode from C6)
 *   8 spend guard -> budget: no model call
 *
 * The IP-day and session counts stay counted for a budget turn: the visitor
 * still gets a reply (quick answers mode from C6). The global count is for
 * model turns only. `counted` lists the keys to give back if the turn then
 * fails before any text (owner, C5 Q8).
 */

export type LimitValues = {
  ipBurstPerMinute: number;
  ipPerDay: number;
  globalPerDay: number;
  maxUserMessagesPerSession: number;
};

export type ChecksInput = {
  store: LimitStore;
  keys: LimitKeys;
  ip: string;
  session: string;
  limits: LimitValues;
  budget: Budget;
  now: Date;
  /** Development eval key (C5 section 8): skips 4 to 7; spend is still counted but never blocks (owner, C5 Q5). */
  evalBypass?: boolean;
};

export type CheckOutcome =
  | { kind: "ok"; counted: string[] }
  | { kind: "budget"; limit: "global" | "spend"; counted: string[] }
  | {
      kind: "reject";
      limit: "rate" | "daily" | "session";
      status: 429;
      body: ChatErrorBody;
      retryAfter?: number;
    };

/**
 * Two round trips to the store instead of six: the burst window and the
 * spend totals are read together, then the three counters are incremented
 * together and judged in check order. Every increment a failure doesn't
 * keep is taken back, so the outcome is the same as running them one by one.
 */
export async function runChecks(input: ChecksInput): Promise<CheckOutcome> {
  const { store, keys, ip, session, limits, now } = input;

  // Eval requests skip 4 to 7, and spend never blocks them (owner, C5 Q5): nothing to check.
  if (input.evalBypass) return { kind: "ok", counted: [] };

  const giveBack = (list: string[]) => Promise.all(list.map((key) => store.decrement(key)));

  // 4 (and the reads for 8). Burst: a sliding window of a minute.
  const [burst, spend] = await Promise.all([
    store.window(keys.burst(ip), limits.ipBurstPerMinute, 60),
    readSpend(store, keys, now),
  ]);
  if (!burst.ok) {
    return reject("rate", { reason: "rate", retryAfter: burst.retryAfterSec }, burst.retryAfterSec);
  }

  // 5 to 7. IP day (24 h from the IP's first message), session (24 h like the cookie), global (UTC day).
  const ipKey = keys.ipDay(ip);
  const sessionKey = keys.session(session);
  const globalKey = keys.globalDay(now);
  const [ipCount, sessionCount, globalCount] = await Promise.all([
    store.increment(ipKey, TTL.ipDay),
    store.increment(sessionKey, TTL.session),
    store.increment(globalKey, TTL.globalDay),
  ]);

  if (ipCount > limits.ipPerDay) {
    const [, retryAfterSec] = await Promise.all([giveBack([ipKey, sessionKey, globalKey]), store.ttl(ipKey)]);
    const retryAfter = retryAfterSec || TTL.ipDay;
    return reject("daily", { reason: "rate", retryAfter, period: "day" }, retryAfter);
  }
  if (sessionCount > limits.maxUserMessagesPerSession) {
    await giveBack([ipKey, sessionKey, globalKey]);
    return reject("session", { reason: "session" });
  }
  // The visitor's own counts stay for a budget turn; the global count is for model turns only.
  if (globalCount > limits.globalPerDay) {
    await giveBack([globalKey]);
    return { kind: "budget", limit: "global", counted: [ipKey, sessionKey] };
  }

  // 8. Spend guard.
  if (isOverBudget(spend, input.budget)) {
    await giveBack([globalKey]);
    return { kind: "budget", limit: "spend", counted: [ipKey, sessionKey] };
  }

  return { kind: "ok", counted: [ipKey, sessionKey, globalKey] };
}

function reject(
  limit: "rate" | "daily" | "session",
  body: ChatErrorBody,
  retryAfter?: number,
): CheckOutcome {
  return { kind: "reject", limit, status: 429, body, ...(retryAfter ? { retryAfter } : {}) };
}
