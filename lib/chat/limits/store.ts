import "server-only";

/**
 * The storage behind the chat limits (Tech.md 8.3). Two adapters share this
 * interface: Upstash Redis (shared by every server instance) and an
 * in-memory fallback (per instance, best effort). Keys arrive already
 * prefixed (`bb:<BUSINESS_ID>:…`); the adapters don't add their own.
 */
export interface LimitStore {
  readonly kind: "upstash" | "memory";
  /** Sliding window: at most `limit` hits per `windowSec`. A denied hit isn't counted. */
  window(key: string, limit: number, windowSec: number): Promise<{ ok: boolean; retryAfterSec: number }>;
  /** Adds 1 and returns the new count. The TTL is set on the first increment only. */
  increment(key: string, ttlSec: number): Promise<number>;
  /** Takes 1 back from an existing counter (never creates one, never below 0). */
  decrement(key: string): Promise<void>;
  /** Seconds until the key expires; 0 when it doesn't exist. */
  ttl(key: string): Promise<number>;
  /** Adds `amount` and returns the new total. The TTL is set on the first add only. */
  addFloat(key: string, amount: number, ttlSec: number): Promise<number>;
  /** The current total, 0 when the key doesn't exist. */
  getFloat(key: string): Promise<number>;
}
