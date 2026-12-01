import "server-only";

/** Limit keys and TTLs (Tech.md 8.3). */

const HOUR = 3600;
export const TTL = {
  ipDay: 24 * HOUR,
  session: 24 * HOUR,
  globalDay: 48 * HOUR,
  spendDay: 48 * HOUR,
  spendMonth: 35 * 24 * HOUR,
  /** The "AI unavailable" flag after an auth, permission or billing error (C6): quick answers for 10 minutes. */
  aiUnavailable: 10 * 60,
} as const;

/** "2026-11-29" and "2026-11", in UTC. */
export function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}
export function utcMonth(now: Date): string {
  return now.toISOString().slice(0, 7);
}

/** Every key is `bb:<BUSINESS_ID>:…`, the same in development and production (owner, C5 Q2). */
export function limitKeys(businessId: string) {
  const prefix = `bb:${businessId}:`;
  return {
    burst: (ip: string) => `${prefix}burst:${ip}`,
    ipDay: (ip: string) => `${prefix}ip:${ip}`,
    session: (session: string) => `${prefix}session:${session}`,
    globalDay: (now: Date) => `${prefix}global:${utcDay(now)}`,
    spendDay: (now: Date) => `${prefix}spend:day:${utcDay(now)}`,
    spendMonth: (now: Date) => `${prefix}spend:month:${utcMonth(now)}`,
    aiUnavailable: () => `${prefix}ai-unavailable`,
  };
}

export type LimitKeys = ReturnType<typeof limitKeys>;
