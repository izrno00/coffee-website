import "server-only";

/**
 * One JSON line per turn (Tech.md 8.6), written by the route inside
 * `after()` so it never delays the response. Metadata only: never message
 * text, names, emails or cart contents. The type is the whitelist; every
 * field is a number, a fixed name or a hash.
 */

export type TurnLimit =
  | "verify" // 403: BotID
  | "rate" // 429: IP burst
  | "daily" // 429: IP per day
  | "session" // 429: session cap (server count or submitted history)
  | "global" // global day cap: no model call
  | "spend" // spend guard: no model call
  | "budget" // no API key, or the API said billing, auth or spend limit
  | "unavailable"; // production without CHAT_SESSION_SECRET

/** Why a turn was answered in quick answers mode (C6, Tech.md 7.9). */
export type FallbackReason =
  | "no_key" // ANTHROPIC_API_KEY missing
  | "secret" // production without CHAT_SESSION_SECRET
  | "global" // global day cap
  | "spend" // spend guard
  | "api" // the API said auth, permission, billing or spend limit; sets the 10-minute flag
  | "flag" // the 10-minute "AI unavailable" flag is still set
  | "simulated"; // development: x-chat-simulate

export type TurnLog = {
  evt: "chat_turn";
  /** "ai" or "fallback" (quick answers) for a streamed turn, null when the request was refused before streaming. */
  mode: "ai" | "fallback" | null;
  /** Why quick answers answered, for a "fallback" turn. */
  fallback: FallbackReason | null;
  status: number;
  iterations: number;
  tools: string[];
  stopReason: string | null;
  ttftMs: number | null;
  totalMs: number;
  usage: { input: number; output: number; cacheRead: number; cacheWrite: number };
  costUsd: number;
  limit: TurnLimit | null;
  /** An error class name ("APIConnectionError", "invalid", "aborted"), never its message. */
  errorClass: string | null;
  /** Which limit store answered: "upstash", "memory" or "upstash+memory" after a fallback. */
  store: string | null;
  session: string | null;
  ip: string | null;
  /** Development eval key in use (C5 section 8). */
  eval?: true;
};

export function emptyTurnLog(): TurnLog {
  return {
    evt: "chat_turn",
    mode: null,
    fallback: null,
    status: 200,
    iterations: 0,
    tools: [],
    stopReason: null,
    ttftMs: null,
    totalMs: 0,
    usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    costUsd: 0,
    limit: null,
    errorClass: null,
    store: null,
    session: null,
    ip: null,
  };
}

/** Builds the line from known fields only, so nothing else can slip in. */
export function formatTurnLog(entry: TurnLog): string {
  const line: TurnLog = {
    evt: "chat_turn",
    mode: entry.mode,
    fallback: entry.fallback,
    status: entry.status,
    iterations: entry.iterations,
    tools: entry.tools.filter((name) => /^[a-z_]{1,40}$/.test(name)),
    stopReason: entry.stopReason,
    ttftMs: entry.ttftMs,
    totalMs: entry.totalMs,
    usage: {
      input: entry.usage.input,
      output: entry.usage.output,
      cacheRead: entry.usage.cacheRead,
      cacheWrite: entry.usage.cacheWrite,
    },
    costUsd: entry.costUsd,
    limit: entry.limit,
    errorClass: entry.errorClass,
    store: entry.store,
    session: entry.session,
    ip: entry.ip,
    ...(entry.eval ? { eval: true as const } : {}),
  };
  return JSON.stringify(line);
}

export function writeTurnLog(entry: TurnLog): void {
  console.info(formatTurnLog(entry));
}
