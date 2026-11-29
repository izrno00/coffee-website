import "server-only";

import type { ChatErrorBody, ChatRequest } from "../protocol";

/**
 * Step 3 of the check order (Tech.md 8.3), right after zod: message length,
 * history size, and the session cap as counted from the submitted history.
 * The server-side session count (limits/checks.ts) is the one that "Start
 * over" can't reset; this check only catches a client that sends too much.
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
