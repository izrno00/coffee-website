import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { freshState } from "./state";
import * as store from "./store";

/** A minimal browser for the store: localStorage plus the `storage` event. */
function fakeWindow({ blocked = false } = {}) {
  const data = new Map<string, string>();
  const handlers = new Set<(event: { key: string | null }) => void>();
  const localStorage = {
    getItem: (key: string) => {
      if (blocked) throw new Error("SecurityError");
      return data.get(key) ?? null;
    },
    setItem: (key: string, value: string) => {
      if (blocked) throw new Error("SecurityError");
      data.set(key, value);
    },
  };
  const win = {
    localStorage,
    addEventListener: (_: string, handler: (event: { key: string | null }) => void) => handlers.add(handler),
    removeEventListener: (_: string, handler: (event: { key: string | null }) => void) => handlers.delete(handler),
  };
  vi.stubGlobal("window", win);
  return {
    data,
    /** Another tab wrote this state. */
    otherTabWrites(value: unknown) {
      data.set(store.STORAGE_KEY, JSON.stringify(value));
      handlers.forEach((handler) => handler({ key: store.STORAGE_KEY }));
    },
    listenerCount: () => handlers.size,
  };
}

const T0 = 1_800_000_000_000;
const stored = (data: Map<string, string>) => JSON.parse(data.get(store.STORAGE_KEY) ?? "null");

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  store.resetForTests();
  store.configure({ persistenceHours: 24, requestTimeoutMs: 30_000, errorText: "Oops" });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("chat store", () => {
  it("saves every change to localStorage", () => {
    const win = fakeWindow();
    store.dispatch({ type: "ui", patch: { greeted: true } });
    expect(stored(win.data).ui.greeted).toBe(true);
  });

  it("starts fresh when the stored chat is older than 24 hours", () => {
    const win = fakeWindow();
    win.data.set(store.STORAGE_KEY, JSON.stringify({ ...freshState(T0 - 25 * 3_600_000), sent: 5 }));
    expect(store.getSnapshot().sent).toBe(0);
  });

  it("starts fresh on corrupt data", () => {
    const win = fakeWindow();
    win.data.set(store.STORAGE_KEY, "]]]");
    expect(store.getSnapshot()).toEqual(freshState(T0));
  });

  it("still works in memory when storage is blocked", () => {
    fakeWindow({ blocked: true });
    expect(() => store.dispatch({ type: "ui", patch: { open: true } })).not.toThrow();
    expect(store.getSnapshot().ui.open).toBe(true);
  });

  it("follows other tabs, keeping its own open state", () => {
    const win = fakeWindow();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    store.dispatch({ type: "ui", patch: { open: true } });

    win.otherTabWrites({ ...freshState(T0), ui: { open: false, greeted: true, unread: true }, sent: 2 });
    expect(store.getSnapshot()).toMatchObject({ sent: 2, ui: { open: true, greeted: true, unread: true } });
    expect(listener).toHaveBeenCalled();

    unsubscribe();
    expect(win.listenerCount()).toBe(0);
  });

  it("ignores other tabs while streaming, then merges at the end of the turn", () => {
    const win = fakeWindow();
    store.subscribe(() => {});
    store.beginTurn(["u1", "a1"]);
    store.dispatch({
      type: "send",
      user: { id: "u1", role: "user", text: "Hi", createdAt: T0 },
      assistant: { id: "a1", role: "assistant", parts: [], source: "ai", status: "streaming", createdAt: T0 + 1 },
      now: T0,
    });

    win.otherTabWrites({ ...freshState(T0), ui: { open: false, greeted: true, unread: false } });
    expect(store.getSnapshot().messages).toHaveLength(2);
    expect(store.getSnapshot().ui.greeted).toBe(false);

    store.dispatch({ type: "event", id: "a1", event: { type: "done" }, now: T0 });
    store.endTurn();
    expect(store.getSnapshot().messages.map((m) => m.id)).toEqual(["u1", "a1"]);
    expect(store.getSnapshot().ui.greeted).toBe(true);
    expect(stored(win.data).messages).toHaveLength(2);
  });

  it("throttles writes while a reply streams", () => {
    const win = fakeWindow();
    store.dispatch({
      type: "send",
      user: { id: "u1", role: "user", text: "Hi", createdAt: T0 },
      assistant: { id: "a1", role: "assistant", parts: [], source: "ai", status: "streaming", createdAt: T0 + 1 },
      now: T0,
    });
    store.dispatch({ type: "event", id: "a1", event: { type: "text", delta: "Hel" }, now: T0 }, { throttle: true });
    store.dispatch({ type: "event", id: "a1", event: { type: "text", delta: "lo" }, now: T0 }, { throttle: true });
    expect(stored(win.data).messages[1].parts).toEqual([]);
    vi.advanceTimersByTime(300);
    expect(stored(win.data).messages[1].parts).toEqual([{ type: "text", text: "Hello" }]);
  });

  it("marks a turn interrupted when the page goes away mid-stream", () => {
    const win = fakeWindow();
    store.dispatch({
      type: "send",
      user: { id: "u1", role: "user", text: "Hi", createdAt: T0 },
      assistant: { id: "a1", role: "assistant", parts: [], source: "ai", status: "streaming", createdAt: T0 + 1 },
      now: T0,
    });
    store.interrupt();
    expect(stored(win.data).messages[1].status).toBe("error");
  });
});
