import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import type { ChatEvent } from "./protocol";

/**
 * SDK errors -> the event that ends the turn (Tech.md 10). Typed error
 * classes only, with one documented exception (`isCreditExhausted`). The SDK has already retried
 * transient failures (2 retries) by the time an error reaches us.
 *
 * "unavailable" (auth, permission, billing, the Console spend limit) means
 * the AI can't be used: the route answers in quick answers mode instead
 * (C6, Tech.md 7.9). Only when some of the AI reply was already shown does it
 * end the turn here, as a retryable error, so AI and scripted text never mix.
 */

export type ErrorKind = "aborted" | "transient" | "unavailable" | "bad_request" | "unknown";

/** The Messages API's error code for a monthly spend cap: a 429 that retrying won't fix. */
const SPEND_LIMIT_CODE = "enforced_spend_limit_reached";

/**
 * The one exception to "typed classes only" (C8): when the account's prepaid
 * credit runs out, the API answers 400 `invalid_request_error` ("Your credit
 * balance is too low…"), not the documented 402 `billing_error`, and carries no
 * error code. Without this, visitors got "Something went wrong" instead of
 * quick answers mode (seen live in the C8 eval run).
 */
const isCreditExhausted = (error: InstanceType<typeof Anthropic.BadRequestError>) =>
  /credit balance is too low/i.test(error.message);

export function classifyError(error: unknown): ErrorKind {
  // Order matters: most specific first (APIUserAbortError and APIConnectionError extend APIError).
  if (error instanceof Anthropic.APIUserAbortError) return "aborted";
  if (error instanceof Error && error.name === "AbortError") return "aborted";
  if (error instanceof Anthropic.APIConnectionError) return "transient"; // includes timeouts
  if (error instanceof Anthropic.RateLimitError) {
    return error.errorCode === SPEND_LIMIT_CODE ? "unavailable" : "transient";
  }
  if (
    error instanceof Anthropic.AuthenticationError ||
    error instanceof Anthropic.PermissionDeniedError ||
    error instanceof Anthropic.PaymentRequiredError
  ) {
    return "unavailable";
  }
  if (error instanceof Anthropic.InternalServerError) return "transient"; // 5xx, overloaded
  if (error instanceof Anthropic.BadRequestError && isCreditExhausted(error)) return "unavailable";
  if (error instanceof Anthropic.BadRequestError || error instanceof Anthropic.NotFoundError) return "bad_request";
  if (error instanceof Anthropic.APIError) return "bad_request"; // other 4xx
  return "unknown";
}

export type ErrorMessages = { error: string };

/** The terminal event for an error, or null when the visitor has gone (aborted). */
export function errorToEvent(error: unknown, messages: ErrorMessages): ChatEvent | null {
  const kind = classifyError(error);
  switch (kind) {
    case "aborted":
      return null;
    case "unavailable": // Retry goes to quick answers mode while the "AI unavailable" flag is set.
    case "transient":
    case "unknown":
      return { type: "error", message: messages.error, retryable: true };
    case "bad_request":
      return { type: "error", message: messages.error, retryable: false };
  }
}

/** A short, safe description for the server log: class, status and type, never message text from the visitor. */
export function describeError(error: unknown): string {
  if (error instanceof Anthropic.APIError) {
    return [error.constructor.name, error.status, error.type, error.errorCode, error.requestID]
      .filter((part) => part !== null && part !== undefined)
      .join(" ");
  }
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}
