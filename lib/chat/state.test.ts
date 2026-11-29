import { describe, expect, it } from "vitest";
import type { ChatEvent } from "./protocol";
import {
  activeLimit,
  BUDGET_PAUSE_MS,
  freshState,
  isStreaming,
  mergeStates,
  messageText,
  parseState,
  reduce,
  retryableText,
  type AssistantMessage,
  type ChatState,
} from "./state";

const HOUR = 3_600_000;
const T0 = 1_800_000_000_000;
const options = { now: T0, persistenceHours: 24, staleStreamMs: 35_000, errorText: "Something went wrong." };

const user = (id: string, text: string) => ({ id, role: "user" as const, text, createdAt: T0 });
const pending = (id: string): AssistantMessage => ({
  id,
  role: "assistant",
  parts: [],
  source: "ai",
  status: "streaming",
  createdAt: T0 + 1,
});

function startTurn(state = freshState(T0), id = "a1", text = "Hi") {
  return reduce(state, { type: "send", user: user(`u-${id}`, text), assistant: pending(id), now: T0 });
}

function play(state: ChatState, id: string, events: ChatEvent[]) {
  return events.reduce((s, event) => reduce(s, { type: "event", id, event, now: T0 + 10 }), state);
}

const assistant = (state: ChatState, id = "a1") =>
  state.messages.find((m): m is AssistantMessage => m.id === id && m.role === "assistant")!;

describe("parseState", () => {
  const saved = (patch: Partial<ChatState> = {}) => JSON.stringify({ ...freshState(T0), ...patch });

  it("starts fresh with nothing stored", () => {
    expect(parseState(null, options)).toEqual(freshState(T0));
  });

  it("reads a valid chat back", () => {
    const state = startTurn();
    const done = play(state, "a1", [{ type: "text", delta: "Hello" }, { type: "done" }]);
    const parsed = parseState(JSON.stringify(done), options);
    expect(parsed.messages).toHaveLength(2);
    expect(messageText(assistant(parsed))).toBe("Hello");
  });

  it("starts fresh on corrupt JSON", () => {
    expect(parseState("{not json", options)).toEqual(freshState(T0));
  });

  it("starts fresh on an unknown version", () => {
    expect(parseState(JSON.stringify({ ...freshState(T0), v: 2 }), options)).toEqual(freshState(T0));
  });

  it("starts fresh when a message has the wrong shape", () => {
    const raw = saved({ messages: [{ id: "x", role: "robot" } as never] });
    expect(parseState(raw, options).messages).toEqual([]);
  });

  it("expires 24 hours after the last message", () => {
    const raw = saved({ updatedAt: T0 - 24 * HOUR - 1, sent: 3 });
    expect(parseState(raw, options)).toEqual(freshState(T0));
  });

  it("keeps a chat that is just under 24 hours old", () => {
    const raw = saved({ updatedAt: T0 - 23 * HOUR, sent: 3 });
    expect(parseState(raw, options).sent).toBe(3);
  });

  it("ends a stale streaming turn as an error, keeping the partial text", () => {
    const streaming = play(startTurn(), "a1", [{ type: "text", delta: "Half a rep" }]);
    const raw = JSON.stringify({ ...streaming, updatedAt: T0 - 60_000 });
    const parsed = parseState(raw, options);
    const reply = assistant(parsed);
    expect(reply.status).toBe("error");
    expect(messageText(reply)).toBe("Half a rep");
    expect(reply.parts.at(-1)).toMatchObject({ type: "notice", kind: "error", retryable: true });
  });

  it("leaves a recent streaming turn alone (another tab may still be streaming it)", () => {
    const streaming = startTurn();
    const parsed = parseState(JSON.stringify({ ...streaming, updatedAt: T0 - 1_000 }), options);
    expect(isStreaming(parsed)).toBe(true);
  });
});

describe("reduce: event sequences", () => {
  it("runs a normal turn: mode, text deltas, suggestions, done", () => {
    let state = startTurn();
    expect(state.sent).toBe(1);
    expect(isStreaming(state)).toBe(true);
    state = play(state, "a1", [
      { type: "mode", value: "ai" },
      { type: "text", delta: "Hello " },
      { type: "text", delta: "there" },
      { type: "suggestions", items: ["Shipping info"] },
      { type: "done" },
    ]);
    const reply = assistant(state);
    expect(reply.parts).toEqual([{ type: "text", text: "Hello there" }]);
    expect(reply.suggestions).toEqual(["Shipping info"]);
    expect(reply.status).toBe("done");
    expect(isStreaming(state)).toBe(false);
  });

  it("starts a new text part after a non-text part", () => {
    const card = { slug: "tamale", name: "Tamale", origin: "Kenya", roast: "light" as const, price: 19, image: "/x.png", sizeGrams: 250 };
    const state = play(startTurn(), "a1", [
      { type: "text", delta: "Try this:" },
      { type: "products", items: [card] },
      { type: "text", delta: "Enjoy!" },
      { type: "done" },
    ]);
    expect(assistant(state).parts.map((p) => p.type)).toEqual(["text", "products", "text"]);
  });

  it("keeps the partial text when an error arrives mid-stream", () => {
    const state = play(startTurn(), "a1", [
      { type: "text", delta: "Our roast days are" },
      { type: "error", message: "Something went wrong.", retryable: true },
    ]);
    const reply = assistant(state);
    expect(reply.status).toBe("error");
    expect(messageText(reply)).toBe("Our roast days are");
    expect(reply.parts.at(-1)).toEqual({ type: "notice", kind: "error", text: "Something went wrong.", retryable: true });
    expect(retryableText(state)).toBe("Hi");
  });

  it("sets the limit and adds a notice on a limit event", () => {
    const state = play(startTurn(), "a1", [
      { type: "limit", reason: "rate", message: "Slow down", retryAfter: 40 },
    ]);
    expect(state.limit).toEqual({ reason: "rate", until: T0 + 10 + 40_000 });
    expect(assistant(state).parts).toEqual([{ type: "notice", kind: "rate", text: "Slow down" }]);
    expect(activeLimit(state, T0 + 20_000)).not.toBeNull();
    expect(activeLimit(state, T0 + 41_000)).toBeNull();
  });

  it("pauses after a budget limit without a wait", () => {
    const state = play(startTurn(), "a1", [{ type: "limit", reason: "budget", message: "Break" }]);
    expect(state.limit).toEqual({ reason: "budget", until: T0 + 10 + BUDGET_PAUSE_MS });
  });

  it("records a failure before the stream with its limit", () => {
    const state = reduce(startTurn(), {
      type: "fail",
      id: "a1",
      notice: { kind: "session", text: "Cap" },
      limit: { reason: "session" },
      now: T0,
    });
    expect(state.limit).toEqual({ reason: "session" });
    expect(assistant(state).status).toBe("done");
    expect(activeLimit(state, T0 + 99 * HOUR)).toEqual({ reason: "session" });
  });

  it("ignores a late failure once the turn has ended", () => {
    const done = play(startTurn(), "a1", [{ type: "text", delta: "Hi" }, { type: "done" }]);
    const after = reduce(done, { type: "fail", id: "a1", notice: { kind: "error", text: "x" }, now: T0 });
    expect(assistant(after).status).toBe("done");
  });

  it("retries: removes the failed reply and resends without counting twice", () => {
    let state = play(startTurn(), "a1", [{ type: "error", message: "Oops", retryable: true }]);
    state = reduce(state, { type: "retry" });
    expect(state.messages.map((m) => m.role)).toEqual(["user"]);
    state = reduce(state, { type: "send", assistant: pending("a2"), now: T0 });
    expect(state.sent).toBe(1);
    expect(state.messages.map((m) => m.id)).toEqual(["u-a1", "a2"]);
  });

  it("start over clears messages but keeps the limit and the count", () => {
    let state = play(startTurn(), "a1", [{ type: "limit", reason: "session", message: "Cap" }]);
    state = reduce(state, { type: "clear", now: T0 });
    expect(state.messages).toEqual([]);
    expect(state.limit).toEqual({ reason: "session" });
    expect(state.sent).toBe(1);
  });

  it("clears an expired rate limit on the next send", () => {
    const limited = { ...freshState(T0), limit: { reason: "rate" as const, until: T0 - 1 } };
    expect(startTurn(limited).limit).toBeNull();
  });
});

describe("mergeStates", () => {
  it("keeps this tab's turn and the other tab's flags; open stays per tab", () => {
    const base = play(startTurn(), "a1", [{ type: "text", delta: "One" }, { type: "done" }]);
    const local = play(startTurn({ ...base, ui: { ...base.ui, open: true } }, "a2", "Two?"), "a2", [
      { type: "text", delta: "Two" },
      { type: "done" },
    ]);
    // The other tab saw the stream half way and dismissed the greeting meanwhile.
    const remoteHalf = play(startTurn(base, "a2", "Two?"), "a2", [{ type: "text", delta: "Tw" }]);
    const remote = { ...remoteHalf, ui: { open: false, greeted: true, unread: false } };

    const merged = mergeStates(local, remote, new Set(["u-a2", "a2"]));
    expect(merged.messages.map((m) => m.id)).toEqual(["u-a1", "a1", "u-a2", "a2"]);
    expect(messageText(assistant(merged, "a2"))).toBe("Two");
    expect(merged.ui).toEqual({ open: true, greeted: true, unread: false });
  });

  it("adds this tab's turn back if the other tab's snapshot doesn't have it", () => {
    const local = play(startTurn(), "a1", [{ type: "done" }]);
    const merged = mergeStates(local, freshState(T0), new Set(["u-a1", "a1"]));
    expect(merged.messages.map((m) => m.id)).toEqual(["u-a1", "a1"]);
    expect(merged.sent).toBe(1);
  });
});

describe("C4 parts", () => {
  const lead = {
    type: "wholesale",
    typeLabel: "Wholesale",
    name: "Sam",
    email: "sam@cafe.example",
    company: null,
    message: "Beans",
    summary: "Wholesale.",
  };
  const withLead = () =>
    play(startTurn(), "a1", [{ type: "lead_draft", mode: "confirm", lead }, { type: "done" }]);
  const leadPart = (state: ChatState) => assistant(state).parts[0];

  it("never stores a raw cart_add event: the client applies it first", () => {
    const state = play(startTurn(), "a1", [
      { type: "cart_add", items: [{ slug: "tamale", name: "Tamale", quantity: 2, capped: false }] },
    ]);
    expect(assistant(state).parts).toEqual([]);
  });

  it("stores an applied cart change and marks Undo once", () => {
    const items = [{ slug: "tamale", name: "Tamale", quantity: 2, capped: false, previous: 0 }];
    let state = reduce(startTurn(), { type: "cart_applied", id: "a1", items, now: T0 });
    expect(assistant(state).parts).toEqual([{ type: "cart_add", items, applied: true }]);
    state = reduce(state, { type: "cart_undo", id: "a1", part: 0, now: T0 });
    expect(assistant(state).parts[0]).toMatchObject({ undone: true });
    expect(reduce(state, { type: "cart_undo", id: "a1", part: 0, now: T0 })).toBe(state);
    // A wrong part index or type changes nothing.
    expect(reduce(state, { type: "cart_undo", id: "a1", part: 3, now: T0 })).toBe(state);
  });

  it("saves edits and send states on the lead card, and a sent card is final", () => {
    let state = withLead();
    expect(leadPart(state)).toEqual({ type: "lead", lead, mode: "confirm" });

    const edited = { ...lead, name: "Sam R" };
    state = reduce(state, { type: "lead_update", id: "a1", part: 0, patch: { lead: edited, edited: true }, now: T0 });
    state = reduce(state, { type: "lead_update", id: "a1", part: 0, patch: { status: "sending" }, now: T0 });
    state = reduce(state, { type: "lead_update", id: "a1", part: 0, patch: { status: "sent" }, now: T0 });
    expect(leadPart(state)).toMatchObject({ lead: edited, edited: true, status: "sent" });

    expect(reduce(state, { type: "lead_update", id: "a1", part: 0, patch: { status: "failed" }, now: T0 })).toBe(state);
  });

  it("brings a card caught in sending back as idle after a reload (owner, C4 Q9)", () => {
    const state = reduce(withLead(), { type: "lead_update", id: "a1", part: 0, patch: { status: "sending" }, now: T0 });
    const parsed = parseState(JSON.stringify(state), options);
    expect(leadPart(parsed)).toMatchObject({ status: "idle" });
  });
});
