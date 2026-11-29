import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { classifyError, errorToEvent } from "./errors";
import { checkRequest, clientIp, createBurstLimiter } from "./limits";
import type { ChatRequest } from "./protocol";

const LIMITS = { maxMessageChars: 500, maxUserMessagesPerSession: 20 };

const requestWith = (userTurns: number, lastText = "hi"): ChatRequest => ({
  messages: Array.from({ length: userTurns * 2 - 1 }, (_, index) =>
    index % 2 === 0
      ? { role: "user" as const, text: index === userTurns * 2 - 2 ? lastText : "q" }
      : { role: "assistant" as const, text: "a" },
  ),
  context: { path: "/", cart: [] },
});

describe("checkRequest", () => {
  it("passes a normal request", () => {
    expect(checkRequest(requestWith(3), LIMITS)).toBeNull();
    expect(checkRequest(requestWith(20), LIMITS)).toBeNull();
  });

  it("rejects messages over the length limit", () => {
    expect(checkRequest(requestWith(1, "x".repeat(501)), LIMITS)).toEqual({ status: 400, body: { error: "too_long" } });
    expect(checkRequest(requestWith(1, "x".repeat(500)), LIMITS)).toBeNull();
  });

  it("stops after the session cap", () => {
    expect(checkRequest(requestWith(21), LIMITS)).toEqual({ status: 429, body: { reason: "session" } });
  });

  it("rejects an oversized history", () => {
    const request = requestWith(1);
    request.messages = [...Array(41).fill({ role: "assistant", text: "a" }), { role: "user", text: "hi" }];
    expect(checkRequest(request, LIMITS)).toEqual({ status: 400, body: { error: "invalid" } });
  });
});

describe("createBurstLimiter", () => {
  it("allows a burst, then asks to wait, then refills", () => {
    let now = 0;
    const limiter = createBurstLimiter(8, 60_000, () => now);
    for (let index = 0; index < 8; index++) expect(limiter.take("ip")).toBeNull();
    expect(limiter.take("ip")).toBe(8); // one token takes 7.5 s
    expect(limiter.take("other-ip")).toBeNull();
    now += 7_500;
    expect(limiter.take("ip")).toBeNull();
    expect(limiter.take("ip")).not.toBeNull();
  });

  it("prunes idle keys", () => {
    let now = 0;
    const limiter = createBurstLimiter(8, 60_000, () => now);
    limiter.take("a");
    limiter.take("b");
    expect(limiter.size()).toBe(2);
    now += 120_000;
    limiter.take("c");
    expect(limiter.size()).toBe(1);
  });
});

describe("clientIp", () => {
  it("reads the first forwarded address, then x-real-ip", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});

describe("errors", () => {
  const headers = new Headers();
  const messages = { error: "Something went wrong", budget: "Limit" };
  const apiError = (status: number, type: string, code?: string) =>
    Anthropic.APIError.generate(status, { type: "error", error: { type, message: "x", ...(code ? { details: { error_code: code } } : {}) } }, "x", headers);

  it("treats 429, 5xx, overloaded and connection errors as retryable", () => {
    for (const error of [
      apiError(429, "rate_limit_error"),
      apiError(500, "api_error"),
      apiError(529, "overloaded_error"),
      new Anthropic.APIConnectionError({ message: "offline" }),
    ]) {
      expect(errorToEvent(error, messages)).toEqual({ type: "error", message: messages.error, retryable: true });
    }
  });

  it("treats auth, permission, billing and the spend cap as budget limits", () => {
    for (const error of [
      apiError(401, "authentication_error"),
      apiError(403, "permission_error"),
      apiError(402, "billing_error"),
      apiError(429, "rate_limit_error", "enforced_spend_limit_reached"),
    ]) {
      expect(classifyError(error)).toBe("unavailable");
      expect(errorToEvent(error, messages)).toEqual({ type: "limit", reason: "budget", message: messages.budget });
    }
  });

  it("treats a bad request as not retryable and an abort as no event", () => {
    expect(errorToEvent(apiError(400, "invalid_request_error"), messages)).toEqual({
      type: "error",
      message: messages.error,
      retryable: false,
    });
    expect(errorToEvent(new Anthropic.APIUserAbortError(), messages)).toBeNull();
  });
});
