import Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RunTurnOptions } from "@/lib/chat/engine";
import { readNdjson, type ChatEvent } from "@/lib/chat/protocol";

// The engine is replaced per test, so no model is ever called.
const runTurn = vi.fn<(options: RunTurnOptions) => Promise<unknown>>();
vi.mock("@/lib/chat/engine", () => ({ runTurn: (options: RunTurnOptions) => runTurn(options) }));

const { POST } = await import("./route");

const summary = {
  calls: 1,
  tools: [],
  stopReason: "end_turn",
  textSent: true,
  usage: { calls: 1, inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0, costUsd: 0 },
};

let ip = 0;
const post = (body: unknown, signal?: AbortSignal) =>
  POST(
    new Request("http://localhost/api/chat", {
      method: "POST",
      // A fresh IP per request keeps the burst limiter out of the way.
      headers: { "Content-Type": "application/json", "x-forwarded-for": `198.51.100.${ip++}` },
      body: JSON.stringify(body),
      signal,
    }),
  );

const valid = { messages: [{ role: "user", text: "hi" }], context: { path: "/", cart: [] } };

async function events(response: Response) {
  const list: ChatEvent[] = [];
  for await (const event of readNdjson(response.body!)) list.push(event);
  return list;
}

const terminal = (list: ChatEvent[]) => list.filter((event) => ["done", "error", "limit"].includes(event.type));

beforeEach(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  runTurn.mockReset();
});

describe("POST /api/chat", () => {
  it("streams NDJSON: mode first, then the turn, then exactly one done", async () => {
    runTurn.mockImplementation(async ({ emit }) => {
      emit({ type: "text", delta: "Hello!" });
      return summary;
    });
    const response = await post(valid);
    expect(response.headers.get("content-type")).toBe("application/x-ndjson; charset=utf-8");
    expect(response.headers.get("cache-control")).toBe("no-store, no-transform");
    const list = await events(response);
    expect(list[0]).toEqual({ type: "mode", value: "ai" });
    expect(list[1]).toEqual({ type: "text", delta: "Hello!" });
    expect(terminal(list)).toEqual([expect.objectContaining({ type: "done" })]);
    expect(list.at(-1)?.type).toBe("done");
  });

  it("ends a transient failure with one retryable error", async () => {
    runTurn.mockImplementation(async ({ emit }) => {
      emit({ type: "text", delta: "Partial" });
      throw new Anthropic.APIConnectionError({ message: "socket hang up" });
    });
    const list = await events(await post(valid));
    expect(terminal(list)).toEqual([{ type: "error", message: "Something went wrong, please try again.", retryable: true }]);
  });

  it("ends an auth or billing failure with a budget limit", async () => {
    runTurn.mockRejectedValue(Anthropic.APIError.generate(402, { type: "error", error: { type: "billing_error", message: "x" } }, "x", new Headers()));
    const list = await events(await post(valid));
    expect(terminal(list)).toEqual([expect.objectContaining({ type: "limit", reason: "budget" })]);
  });

  it("gives a budget limit without calling the model when there's no API key", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    const list = await events(await post(valid));
    expect(runTurn).not.toHaveBeenCalled();
    expect(terminal(list)).toEqual([expect.objectContaining({ type: "limit", reason: "budget" })]);
  });

  it("stops the model call and closes the stream when the visitor leaves", async () => {
    let seenSignal: AbortSignal | undefined;
    runTurn.mockImplementation(({ signal }) => {
      seenSignal = signal;
      return new Promise((_, reject) => signal?.addEventListener("abort", () => reject(new Anthropic.APIUserAbortError())));
    });
    const response = await post(valid);
    const reader = response.body!.getReader();
    await reader.read(); // the mode event
    await reader.cancel(); // the visitor goes away
    await vi.waitFor(() => expect(seenSignal?.aborted).toBe(true));
  });

  it("returns JSON errors before streaming", async () => {
    expect((await post({ messages: [] })).status).toBe(400);
    const tooLong = await post({ ...valid, messages: [{ role: "user", text: "x".repeat(501) }] });
    expect(tooLong.status).toBe(400);
    expect(await tooLong.json()).toEqual({ error: "too_long" });
    expect(runTurn).not.toHaveBeenCalled();
  });
});
