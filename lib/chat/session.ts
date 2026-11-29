import "server-only";

import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";

/**
 * The signed chat session cookie (Tech.md 8.4) and the hashing of IPs and
 * session ids for keys and logs (8.3). Both use `CHAT_SESSION_SECRET`.
 *
 * `bb_chat_sid` = `<uuid>.<HMAC-SHA256(secret, uuid) as base64url>`. It ties
 * the session cap to the browser: "Start over" in the widget doesn't touch it.
 */

export const SESSION_COOKIE = "bb_chat_sid";
export const SESSION_MAX_AGE_SEC = 24 * 3600;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// ---------------------------------------------------------------------------
// The secret
// ---------------------------------------------------------------------------

let ephemeral: string | undefined;
let warned = false;

/**
 * `CHAT_SESSION_SECRET`, or in development an ephemeral per-process secret
 * (one warning). In production a missing secret returns null and logs an
 * error: the chat is then unavailable (limit/budget now, quick answers from C6).
 */
export function sessionSecret(env: NodeJS.ProcessEnv = process.env): string | null {
  const secret = env.CHAT_SESSION_SECRET?.trim();
  if (secret) return secret;

  if (env.NODE_ENV === "production") {
    console.error("[chat] CHAT_SESSION_SECRET is not set: the chat runs without the AI until it is");
    return null;
  }
  if (!warned) {
    warned = true;
    console.warn("[chat] CHAT_SESSION_SECRET is not set: using a per-process secret (sessions reset on restart)");
  }
  ephemeral ??= randomBytes(32).toString("base64url");
  return ephemeral;
}

// ---------------------------------------------------------------------------
// Signing and verifying
// ---------------------------------------------------------------------------

const mac = (secret: string, value: string) => createHmac("sha256", secret).update(value).digest("base64url");

export function signSession(id: string, secret: string): string {
  return `${id}.${mac(secret, id)}`;
}

/** The session id from a cookie value, or null when it's malformed or the signature doesn't match. */
export function verifySession(value: string | undefined, secret: string): string | null {
  if (!value) return null;
  const dot = value.indexOf(".");
  if (dot <= 0) return null;
  const id = value.slice(0, dot);
  if (!UUID.test(id)) return null;

  const given = Buffer.from(value.slice(dot + 1));
  const expected = Buffer.from(mac(secret, id));
  // timingSafeEqual needs equal lengths; the length of a valid MAC isn't a secret.
  if (given.length !== expected.length) return null;
  return timingSafeEqual(given, expected) ? id : null;
}

/** One cookie's value from a `Cookie` header. */
export function readCookie(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return undefined;
}

export type ChatSession = {
  id: string;
  /** A `Set-Cookie` value when the cookie was missing or tampered with, otherwise null. */
  setCookie: string | null;
};

/** The visitor's session from the request, or a new one with the cookie to set. */
export function resolveSession(
  headers: Headers,
  secret: string,
  { secure = process.env.NODE_ENV === "production" }: { secure?: boolean } = {},
): ChatSession {
  const id = verifySession(readCookie(headers.get("cookie"), SESSION_COOKIE), secret);
  if (id) return { id, setCookie: null };

  const fresh = randomUUID();
  return { id: fresh, setCookie: sessionCookie(signSession(fresh, secret), secure) };
}

/** httpOnly, SameSite=Lax, Path=/api/chat, 24 h, Secure in production (Tech.md 8.4). */
export function sessionCookie(value: string, secure: boolean): string {
  return [
    `${SESSION_COOKIE}=${value}`,
    "Path=/api/chat",
    `Max-Age=${SESSION_MAX_AGE_SEC}`,
    "HttpOnly",
    "SameSite=Lax",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

// ---------------------------------------------------------------------------
// IPs and hashing
// ---------------------------------------------------------------------------

/** The client IP from the proxy headers: first `x-forwarded-for` entry, or `x-real-ip`, or "unknown". */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}

/**
 * `HMAC(secret, value)` as 16 hex characters. Used for IPs and session ids
 * before they go into any key or log line: raw IPs are never stored or logged.
 */
export function hashId(value: string, secret: string): string {
  return createHmac("sha256", secret).update(value).digest("hex").slice(0, 16);
}
