import "server-only";

import type { ChatErrorBody, ChatRequest } from "./protocol";

/**
 * Basic checks before any model call (Chat-roadmap C2). C5 replaces the
 * in-memory store with Upstash and adds the IP day limit, the global day
 * limit, the signed session cookie and the spend guard.
 */

export type LimitFailure = { status: 400 | 429; body: ChatErrorBody; retryAfter?: number };

export type RequestLimits = {
  maxMessageChars: number;
  maxUserMessagesPerSession: number;
};

/** Message length, history size and the session cap, counted from the submitted messages. */
export function checkRequest(request: ChatRequest, limits: RequestLimits): LimitFailure | null {
  const userMessages = request.messages.filter((message) => message.role === "user");

  if (userMessages.some((message) => message.text.length > limits.maxMessageChars)) {
    return { status: 400, body: { error: "too_long" } };
  }
  if (userMessages.length > limits.maxUserMessagesPerSession) {
    return { status: 429, body: { reason: "session" } };
  }
  // A real session holds at most one assistant reply per visitor message.
  if (request.messages.length > limits.maxUserMessagesPerSession * 2) {
    return { status: 400, body: { error: "invalid" } };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Per-IP burst limit: a token bucket per IP, in memory, pruned
// ---------------------------------------------------------------------------

type Bucket = { tokens: number; updatedAt: number };

export type BurstLimiter = {
  /** Takes one token. Returns null when allowed, or the seconds to wait. */
  take(key: string): number | null;
  size(): number;
};

/**
 * `capacity` requests at once, refilled evenly over `windowMs`. Full buckets
 * (idle keys) are pruned, so memory stays bounded by recently active IPs.
 */
export function createBurstLimiter(
  capacity: number,
  windowMs = 60_000,
  now: () => number = Date.now,
): BurstLimiter {
  const buckets = new Map<string, Bucket>();
  const refillPerMs = capacity / windowMs;
  let lastPrune = now();

  const refill = (bucket: Bucket, at: number) => {
    bucket.tokens = Math.min(capacity, bucket.tokens + (at - bucket.updatedAt) * refillPerMs);
    bucket.updatedAt = at;
  };

  const prune = (at: number) => {
    if (at - lastPrune < windowMs) return;
    lastPrune = at;
    for (const [key, bucket] of buckets) {
      refill(bucket, at);
      if (bucket.tokens >= capacity) buckets.delete(key);
    }
  };

  return {
    take(key) {
      const at = now();
      prune(at);
      const bucket = buckets.get(key) ?? { tokens: capacity, updatedAt: at };
      refill(bucket, at);
      buckets.set(key, bucket);

      if (bucket.tokens >= 1) {
        bucket.tokens -= 1;
        return null;
      }
      return Math.max(1, Math.ceil((1 - bucket.tokens) / refillPerMs / 1000));
    },
    size: () => buckets.size,
  };
}

/** The client IP from the proxy headers (first `x-forwarded-for` entry, or `x-real-ip`). */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}
