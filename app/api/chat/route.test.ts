import Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RunTurnOptions } from "@/lib/chat/engine";
import { readNdjson, type ChatEvent } from "@/lib/chat/protocol";

// The engine is replaced per test, so no model is ever called.
const runTurn = vi.fn<(options: RunTurnOptions) => Promise<unknown>>();
vi.mock("@/lib/chat/engine", () => ({ runTurn: (options: RunTurnOptions) => runTurn(options) }));

// BotID's verdict and `after()` callbacks, under the test's control. No Upstash env here, so limits use memory.
const hoisted = vi.hoisted(() => ({ verdict: { isBot: false }, afterTasks: [] as Promise<unknown>[] }));
vi.mock("botid/server", () => ({ checkBotId: async () => hoisted.verdict }));
vi.mock("next/server", () => ({
  after: (task: () => unknown) => hoisted.afterTasks.push(Promise.resolve().then(task)),
}));

const { POST } = await import("./route");

const SECRET = "route-test-secret";

const summary = {
  calls: 1,
  tools: [],
  model: "claude-sonnet-5-5",
  stopReason: "end_turn",
  textSent: true,
  usage: { calls: 1, inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0, costUsd: 0 },
};

let ipCounter = 0;
type PostOptions = { ip?: string; cookie?: string; headers?: Record<string, string> };
const post = (body: unknown, options: PostOptions = {}) =>
  POST(
    new Request("http://localhost/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // A fresh IP per request keeps the burst limiter out of the way unless a test picks one.
        "x-forwarded-for": options.ip ?? `198.51.100.${ipCounter++}`,
        ...(options.cookie ? { cookie: options.cookie } : {}),
        ...options.headers,
      },
      body: JSON.stringify(body),
    }),
  );

/** `bb_chat_sid=…` from a response, ready to send back. */
const cookieOf = (response: Response) => response.headers.get("set-cookie")?.split(";")[0];

/** Runs the `after()` callbacks (spend and the log line) and returns the log lines written. */
async function flushAfter() {
  await Promise.all(hoisted.afterTasks.splice(0));
  const info = vi.mocked(console.info);
  return info.mock.calls.map(([line]) => String(line)).filter((line) => line.startsWith('{"evt":"chat_turn"'));
}

const valid = { messages: [{ role: "user", text: "hi" }], context: { path: "/", cart: [] } };

async function events(response: Response) {
  const list: ChatEvent[] = [];
  for await (const event of readNdjson(response.body!)) list.push(event);
  return list;
}

const terminal = (list: ChatEvent[]) => list.filter((event) => ["done", "error", "limit"].includes(event.type));

beforeEach(() => {
  hoisted.verdict = { isBot: false };
  hoisted.afterTasks.length = 0;
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  vi.stubEnv("CHAT_SESSION_SECRET", SECRET);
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

  it("C6: an auth or billing error gives quick answers, sets the flag, and AI mode comes back when it expires", async () => {
    // Development, so the flag can be shortened to 1 s; it has expired before the next test runs.
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("CHAT_UNAVAILABLE_TTL_SEC", "1");
    runTurn.mockRejectedValue(Anthropic.APIError.generate(402, { type: "error", error: { type: "billing_error", message: "x" } }, "x", new Headers()));

    const first = await events(await post(valid));
    expect(first[0]).toEqual({ type: "mode", value: "ai" });
    expect(first).toContainEqual({ type: "mode", value: "fallback" });
    expect(first.some((event) => event.type === "text")).toBe(true);
    expect(terminal(first)).toEqual([{ type: "done" }]);
    expect(runTurn).toHaveBeenCalledTimes(1);

    // While the flag is set, no model call at all.
    const second = await events(await post(valid));
    expect(second[0]).toEqual({ type: "mode", value: "fallback" });
    expect(runTurn).toHaveBeenCalledTimes(1);

    // Once it expires, AI mode again, without a restart.
    await new Promise((resolve) => setTimeout(resolve, 1100));
    runTurn.mockImplementation(async ({ emit }) => {
      emit({ type: "text", delta: "Back!" });
      return summary;
    });
    const third = await events(await post(valid));
    expect(third[0]).toEqual({ type: "mode", value: "ai" });
    expect(runTurn).toHaveBeenCalledTimes(2);
  });

  it("C6: an auth error after AI text ends with a retryable error, never mixed with quick answers", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("CHAT_UNAVAILABLE_TTL_SEC", "1");
    runTurn.mockImplementation(async ({ emit }) => {
      emit({ type: "text", delta: "Let me check" });
      throw Anthropic.APIError.generate(401, { type: "error", error: { type: "authentication_error", message: "x" } }, "x", new Headers());
    });
    const list = await events(await post(valid));
    expect(list.some((event) => event.type === "mode" && event.value === "fallback")).toBe(false);
    expect(terminal(list)).toEqual([{ type: "error", message: "Something went wrong, please try again.", retryable: true }]);
  });

  it("C6: no API key gives quick answers without calling the model, logged as fallback", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    const list = await events(await post({ ...valid, messages: [{ role: "user", text: "Do you have decaf?" }] }));
    expect(runTurn).not.toHaveBeenCalled();
    expect(list[0]).toEqual({ type: "mode", value: "fallback" });
    expect(list.filter((event) => event.type === "products")).toHaveLength(1);
    expect(terminal(list)).toEqual([{ type: "done" }]);
    const [line] = await flushAfter();
    expect(JSON.parse(line)).toMatchObject({ mode: "fallback", fallback: "no_key", costUsd: 0, status: 200 });
    expect(line).not.toContain("decaf");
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

describe("POST /api/chat: protection (C5)", () => {
  const ok = () =>
    runTurn.mockImplementation(async ({ emit }) => {
      emit({ type: "text", delta: "Hi!" });
      return summary;
    });

  it("1: refuses a bot with 403 verify before anything else", async () => {
    hoisted.verdict = { isBot: true };
    const response = await post(valid);
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ reason: "verify" });
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(runTurn).not.toHaveBeenCalled();
  });

  it("2: issues a signed session cookie before streaming, keeps a valid one, replaces a tampered one", async () => {
    ok();
    const first = await post(valid);
    const setCookie = first.headers.get("set-cookie")!;
    expect(setCookie).toMatch(/^bb_chat_sid=[0-9a-f-]{36}\.[\w-]+; Path=\/api\/chat; Max-Age=86400; HttpOnly; SameSite=Lax$/);
    await events(first);

    const again = await post(valid, { cookie: cookieOf(first) });
    expect(again.headers.get("set-cookie")).toBeNull();
    await events(again);

    const tampered = await post(valid, { cookie: `${cookieOf(first)}x` });
    expect(cookieOf(tampered)).toMatch(/^bb_chat_sid=/);
    expect(cookieOf(tampered)).not.toBe(cookieOf(first));
    await events(tampered);
  });

  it("6: the session cap holds across Start over (a fresh history) and new IPs, until the cookie changes", async () => {
    ok();
    const first = await post(valid);
    const cookie = cookieOf(first)!;
    await events(first);
    for (let sent = 1; sent < 20; sent++) await events(await post(valid, { cookie }));

    // Message 21 with the same cookie but a one-message history, as after "Start over" or in a new tab.
    const capped = await post(valid, { cookie });
    expect(capped.status).toBe(429);
    expect(await capped.json()).toEqual({ reason: "session" });

    // Cleared cookies: a new session.
    const fresh = await post(valid);
    expect(fresh.status).toBe(200);
    await events(fresh);
  });

  it("4: rapid-fire messages from one IP hit the burst limit with retryAfter", async () => {
    ok();
    const ip = "203.0.113.50";
    for (let i = 0; i < 8; i++) await events(await post(valid, { ip }));
    const limited = await post(valid, { ip });
    expect(limited.status).toBe(429);
    const body = await limited.json();
    expect(body).toMatchObject({ reason: "rate" });
    expect(body.retryAfter).toBeGreaterThan(0);
    expect(limited.headers.get("retry-after")).toBe(String(body.retryAfter));
  });

  it("gives the counts back when a turn fails before any text, so Retry is fair", async () => {
    runTurn.mockRejectedValue(new Anthropic.APIConnectionError({ message: "socket hang up" }));
    const first = await post(valid);
    const cookie = cookieOf(first)!;
    await events(first);
    for (let i = 0; i < 25; i++) {
      const response = await post(valid, { cookie });
      expect(response.status).toBe(200); // never capped: each failed turn gave its count back
      await events(response);
    }
  });

  it("8: the spend guard stops model calls once the day's total is reached", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2031-03-03T10:00:00Z")); // a day no other test spends on
    try {
      runTurn.mockImplementation(async ({ emit }) => {
        emit({ type: "text", delta: "Hi!" });
        return { ...summary, usage: { ...summary.usage, costUsd: 0.6 } };
      });
      await events(await post(valid));
      await flushAfter(); // the spend is recorded after the response
      runTurn.mockClear();

      const list = await events(await post(valid));
      expect(runTurn).not.toHaveBeenCalled();
      // Quick answers mode instead (C6).
      expect(list[0]).toEqual({ type: "mode", value: "fallback" });
      expect(terminal(list)).toEqual([{ type: "done" }]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("writes one metadata log line per turn: no message text, no raw IP", async () => {
    runTurn.mockImplementation(async ({ emit }) => {
      emit({ type: "text", delta: "Our Ethiopia is lovely." });
      return { ...summary, tools: ["show_products"], usage: { ...summary.usage, costUsd: 0.0042 } };
    });
    const secret = "my email is visitor@example.com, ship to 1 Main St";
    await events(await post({ ...valid, messages: [{ role: "user", text: secret }] }, { ip: "203.0.113.77" }));
    const [line] = await flushAfter();
    const entry = JSON.parse(line);
    expect(entry).toMatchObject({
      evt: "chat_turn",
      mode: "ai",
      status: 200,
      iterations: 1,
      tools: ["show_products"],
      costUsd: 0.0042,
      limit: null,
      store: "memory",
    });
    expect(entry.ip).toMatch(/^[0-9a-f]{16}$/);
    expect(entry.session).toMatch(/^[0-9a-f]{16}$/);
    expect(line).not.toContain("example.com");
    expect(line).not.toContain("Ethiopia");
    expect(line).not.toContain("203.0.113.77");
  });

  it("logs refusals too, with the limit that refused", async () => {
    hoisted.verdict = { isBot: true };
    await post(valid);
    const [line] = await flushAfter();
    expect(JSON.parse(line)).toMatchObject({ status: 403, limit: "verify", mode: null });
  });

  it("eval key (development only) skips the rate limits", async () => {
    ok();
    vi.stubEnv("EVAL_SECRET", "eval-key");
    const ip = "203.0.113.60";
    for (let i = 0; i < 10; i++) {
      const response = await post(valid, { ip, headers: { "x-eval-key": "eval-key" } });
      expect(response.status).toBe(200);
      await events(response);
    }
    // The eval requests weren't counted, and a wrong key gets no bypass: the usual 8 a minute, then 429.
    const wrongKey = () => post(valid, { ip, headers: { "x-eval-key": "nope" } });
    for (let i = 0; i < 8; i++) expect((await wrongKey()).status).toBe(200);
    expect((await wrongKey()).status).toBe(429);
  });

  it("production without CHAT_SESSION_SECRET makes no model call", async () => {
    vi.stubEnv("CHAT_SESSION_SECRET", "");
    vi.stubEnv("NODE_ENV", "production");
    const list = await events(await post(valid));
    expect(runTurn).not.toHaveBeenCalled();
    // Quick answers mode, without counting anything (C6).
    expect(list[0]).toEqual({ type: "mode", value: "fallback" });
    expect(terminal(list)).toEqual([{ type: "done" }]);
  });
});

describe("POST /api/chat: C8 failure drills (development only)", () => {
  const ok = () =>
    runTurn.mockImplementation(async ({ emit }) => {
      emit({ type: "text", delta: "Hi!" });
      return summary;
    });
  const drill = (name: string) => post(valid, { headers: { "x-chat-simulate": name } });

  it("upstash-down: every store call falls back to memory with a warning, and the chat keeps working", async () => {
    ok();
    vi.stubEnv("NODE_ENV", "development");
    const list = await events(await drill("upstash-down"));
    expect(runTurn).toHaveBeenCalledOnce();
    expect(terminal(list)).toEqual([expect.objectContaining({ type: "done" })]);
    const [line] = await flushAfter();
    expect(JSON.parse(line)).toMatchObject({ mode: "ai", store: "upstash+memory" });
  });

  it("spend-guard: the real guard sends the turn to quick answers without calling the model", async () => {
    ok();
    vi.stubEnv("NODE_ENV", "development");
    const list = await events(await drill("spend-guard"));
    expect(runTurn).not.toHaveBeenCalled();
    expect(list[0]).toEqual({ type: "mode", value: "fallback" });
    expect(terminal(list)).toEqual([{ type: "done" }]);
    const [line] = await flushAfter();
    expect(JSON.parse(line)).toMatchObject({ mode: "fallback", fallback: "spend", limit: "spend" });
  });

  it("production ignores the simulate header", async () => {
    ok();
    vi.stubEnv("NODE_ENV", "production");
    for (const name of ["spend-guard", "server-500", "drop"]) {
      const response = await drill(name);
      expect(response.status).toBe(200);
      // A normal AI turn. (`done` still has usage here: the route reads NODE_ENV once, when it loads.)
      expect(terminal(await events(response))).toEqual([expect.objectContaining({ type: "done" })]);
    }
    expect(runTurn).toHaveBeenCalledTimes(3);
  });
});
