import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { classifyError, errorToEvent } from "./errors";

describe("errors", () => {
  const headers = new Headers();
  const messages = { error: "Something went wrong" };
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

  it("classifies auth, permission, billing and the spend cap as unavailable (quick answers in the route)", () => {
    for (const error of [
      apiError(401, "authentication_error"),
      apiError(403, "permission_error"),
      apiError(402, "billing_error"),
      apiError(429, "rate_limit_error", "enforced_spend_limit_reached"),
    ]) {
      expect(classifyError(error)).toBe("unavailable");
      // Reached only when AI text was already shown: a retryable error, never mixed with quick answers (C6).
      expect(errorToEvent(error, messages)).toEqual({ type: "error", message: messages.error, retryable: true });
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
