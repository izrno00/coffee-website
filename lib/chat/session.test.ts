import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clientIp,
  hashId,
  readCookie,
  resolveSession,
  sessionCookie,
  sessionSecret,
  signSession,
  verifySession,
} from "./session";

const SECRET = "test-secret-0123456789";
const ID = "3f9a4c1e-8b2d-4f6a-9c3e-1d2b3c4d5e6f";

afterEach(() => vi.restoreAllMocks());

describe("session cookie", () => {
  it("signs and verifies", () => {
    const value = signSession(ID, SECRET);
    expect(value.startsWith(`${ID}.`)).toBe(true);
    expect(verifySession(value, SECRET)).toBe(ID);
  });

  it("rejects a tampered id, signature, secret or format", () => {
    const value = signSession(ID, SECRET);
    const [, mac] = value.split(".");
    const otherId = "00000000-0000-4000-8000-000000000000";
    expect(verifySession(`${otherId}.${mac}`, SECRET)).toBeNull();
    expect(verifySession(`${ID}.${mac.slice(0, -1)}A`, SECRET)).toBeNull();
    expect(verifySession(`${ID}.${mac}x`, SECRET)).toBeNull();
    expect(verifySession(value, "another-secret")).toBeNull();
    expect(verifySession("not-a-cookie", SECRET)).toBeNull();
    expect(verifySession(`../../etc.${mac}`, SECRET)).toBeNull();
    expect(verifySession(undefined, SECRET)).toBeNull();
  });

  it("keeps a valid cookie and replaces a missing or tampered one", () => {
    const valid = resolveSession(new Headers({ cookie: `other=1; bb_chat_sid=${signSession(ID, SECRET)}` }), SECRET);
    expect(valid).toEqual({ id: ID, setCookie: null });

    for (const cookie of [undefined, `bb_chat_sid=${ID}.forged`]) {
      const fresh = resolveSession(new Headers(cookie ? { cookie } : {}), SECRET, { secure: true });
      expect(fresh.id).not.toBe(ID);
      expect(fresh.setCookie).toContain(`bb_chat_sid=${fresh.id}.`);
      expect(verifySession(readCookie(fresh.setCookie!.split(";")[0], "bb_chat_sid"), SECRET)).toBe(fresh.id);
    }
  });

  it("sets httpOnly, SameSite=Lax, Path=/api/chat, 24 h, and Secure only when asked", () => {
    expect(sessionCookie("v", true)).toBe("bb_chat_sid=v; Path=/api/chat; Max-Age=86400; HttpOnly; SameSite=Lax; Secure");
    expect(sessionCookie("v", false)).not.toContain("Secure");
  });
});

describe("session secret", () => {
  it("uses CHAT_SESSION_SECRET when set", () => {
    expect(sessionSecret({ NODE_ENV: "production", CHAT_SESSION_SECRET: SECRET })).toBe(SECRET);
  });

  it("uses one ephemeral secret per process in development, with one warning", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const first = sessionSecret({ NODE_ENV: "development" });
    const second = sessionSecret({ NODE_ENV: "development" });
    expect(first).toBeTruthy();
    expect(second).toBe(first);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("returns null and logs an error in production", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(sessionSecret({ NODE_ENV: "production" })).toBeNull();
    expect(error).toHaveBeenCalled();
  });
});

describe("IPs", () => {
  it("reads the first forwarded address, then x-real-ip, then unknown", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
    expect(clientIp(new Headers({ "x-real-ip": " 198.51.100.2 " }))).toBe("198.51.100.2");
    expect(clientIp(new Headers({ "x-forwarded-for": " ", "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIp(new Headers())).toBe("unknown");
  });

  it("hashes to 16 hex characters, stable per secret, without the raw value", () => {
    const hash = hashId("203.0.113.7", SECRET);
    expect(hash).toMatch(/^[0-9a-f]{16}$/);
    expect(hashId("203.0.113.7", SECRET)).toBe(hash);
    expect(hashId("203.0.113.8", SECRET)).not.toBe(hash);
    expect(hashId("203.0.113.7", "another-secret")).not.toBe(hash);
    expect(hash).not.toContain("203");
  });
});
