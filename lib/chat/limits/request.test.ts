import { describe, expect, it } from "vitest";
import type { ChatRequest } from "../protocol";
import { checkRequest } from "./request";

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
