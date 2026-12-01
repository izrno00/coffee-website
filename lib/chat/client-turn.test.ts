import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeCart } from "@/test/fake-cart";
import { undoCartAdd } from "./cart";
import { configureClient, sendTurn } from "./client";
import { encodeEvent, type ChatEvent } from "./protocol";
import type { AssistantMessage, ChatState } from "./state";
import * as store from "./store";

/** A browser with localStorage, the `storage` event and `location`. */
function fakeWindow() {
  const data = new Map<string, string>();
  const handlers = new Set<(event: { key: string | null }) => void>();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    },
    location: { pathname: "/shop" },
    addEventListener: (type: string, handler: (event: { key: string | null }) => void) => {
      if (type === "storage") handlers.add(handler);
    },
    removeEventListener: (_: string, handler: (event: { key: string | null }) => void) => handlers.delete(handler),
  });
  return {
    data,
    otherTabWrites(value: ChatState) {
      data.set(store.STORAGE_KEY, JSON.stringify(value));
      handlers.forEach((handler) => handler({ key: store.STORAGE_KEY }));
    },
  };
}

function replyWith(events: ChatEvent[]) {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const encoder = new TextEncoder();
      for (const event of events) controller.enqueue(encoder.encode(encodeEvent(event)));
      controller.close();
    },
  });
  vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status: 200 })));
}

const settings = (cart: ReturnType<typeof fakeCart>) => ({
  maxMessageChars: 500,
  maxUserMessagesPerSession: 20,
  requestTimeoutMs: 30_000,
  messages: { error: "Oops", rateLimited: "{retryAfter}", sessionCap: "cap", budget: "budget", verifyFailed: "verify", dailyLimit: "daily {retryAfter}" },
  cart: cart.ops,
});

const lastAssistant = () =>
  store.getSnapshot().messages.findLast((m): m is AssistantMessage => m.role === "assistant")!;

beforeEach(() => {
  store.resetForTests();
  store.configure({ persistenceHours: 24, requestTimeoutMs: 30_000, errorText: "Oops" });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("cart_add in a real turn (scenario 10)", () => {
  it("adds exactly once: not again on reload or tab sync, and Undo restores the cart", async () => {
    const win = fakeWindow();
    const cart = fakeCart({ oruro: 1 });
    configureClient(settings(cart));
    replyWith([
      { type: "mode", value: "ai" },
      { type: "cart_add", items: [{ slug: "tamale", name: "Tamale", quantity: 2, capped: false }] },
      { type: "text", delta: "Done, two bags." },
      { type: "done" },
    ]);

    await sendTurn("Add two Tamale to my cart");

    expect(cart.calls).toEqual([{ slug: "tamale", quantity: 2 }]);
    expect(cart.lines.get("tamale")).toBe(2);
    const part = lastAssistant().parts.find((p) => p.type === "cart_add")!;
    expect(part).toEqual({
      type: "cart_add",
      applied: true,
      items: [{ slug: "tamale", name: "Tamale", quantity: 2, capped: false, previous: 0 }],
    });

    // Reload: the stored part is read back, nothing is added.
    store.resetForTests();
    expect(store.getSnapshot().messages).toHaveLength(2);
    // Another tab writes the same conversation: still nothing added.
    win.otherTabWrites(store.getSnapshot());
    expect(cart.calls).toHaveLength(1);

    // Undo, as the chip does it.
    const applied = lastAssistant().parts.find((p) => p.type === "cart_add")!;
    if (applied.type !== "cart_add") throw new Error("no cart part");
    undoCartAdd(applied.items, cart.ops);
    store.dispatch({ type: "cart_undo", id: lastAssistant().id, part: 0, now: Date.now() });
    expect(cart.lines.has("tamale")).toBe(false);
    expect(cart.lines.get("oruro")).toBe(1);
    expect(lastAssistant().parts[0]).toMatchObject({ type: "cart_add", undone: true });
  });

  it("records a capped add with the real number of bags", async () => {
    fakeWindow();
    const cart = fakeCart({ tamale: 9 });
    configureClient(settings(cart));
    replyWith([
      { type: "cart_add", items: [{ slug: "tamale", name: "Tamale", quantity: 2, capped: false }] },
      { type: "text", delta: "Added." },
      { type: "done" },
    ]);

    await sendTurn("Add two Tamale");

    expect(cart.lines.get("tamale")).toBe(10);
    expect(lastAssistant().parts[0]).toMatchObject({ items: [{ quantity: 1, capped: true, previous: 9 }] });
  });

  it("sends the real additions and the Undo back as notes on the next turn", async () => {
    fakeWindow();
    const cart = fakeCart();
    configureClient(settings(cart));
    replyWith([
      { type: "cart_add", items: [{ slug: "tamale", name: "Tamale", quantity: 2, capped: false }] },
      { type: "text", delta: "Added." },
      { type: "done" },
    ]);
    await sendTurn("Add two Tamale");
    store.dispatch({ type: "cart_undo", id: lastAssistant().id, part: 0, now: Date.now() });

    replyWith([{ type: "text", delta: "Ok." }, { type: "done" }]);
    await sendTurn("Thanks");

    const fetchMock = vi.mocked(fetch);
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.messages[1]).toEqual({
      role: "assistant",
      text: "Added.",
      notes: { cartAdded: [{ slug: "tamale", quantity: 2 }], cartUndone: true },
    });
  });
});

describe("C8 failure drills end in a clear state", () => {
  // The real dev simulations, fed to the real client turn.
  const fromSimulation = async (kind: "drop" | "malformed" | "server-500" | "hang") => {
    const { simulate } = await import("./simulate");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => simulate(kind, init.signal ?? new AbortController().signal)),
    );
  };

  it.each(["drop", "malformed"] as const)("%s: keeps the partial text and offers Retry", async (kind) => {
    fakeWindow();
    configureClient(settings(fakeCart({})));
    await fromSimulation(kind);

    await sendTurn("When do you roast?");

    const reply = lastAssistant();
    expect(reply.status).toBe("error");
    expect(reply.parts[0]).toMatchObject({ type: "text", text: expect.stringContaining("Simulated reply") });
    expect(reply.parts.at(-1)).toEqual({ type: "notice", kind: "error", text: "Oops", retryable: true });
  });

  it("server-500: a non-JSON error page ends in the error state with Retry", async () => {
    fakeWindow();
    configureClient(settings(fakeCart({})));
    await fromSimulation("server-500");

    await sendTurn("Hello");

    const reply = lastAssistant();
    expect(reply.status).toBe("error");
    expect(reply.parts).toEqual([{ type: "notice", kind: "error", text: "Oops", retryable: true }]);
  });

  it("hang: no events for requestTimeoutMs ends the turn with Retry", async () => {
    fakeWindow();
    configureClient({ ...settings(fakeCart({})), requestTimeoutMs: 50 });
    await fromSimulation("hang");

    await sendTurn("Hello");

    expect(lastAssistant().status).toBe("error");
    expect(lastAssistant().parts.at(-1)).toMatchObject({ type: "notice", kind: "error", retryable: true });
  });
});
