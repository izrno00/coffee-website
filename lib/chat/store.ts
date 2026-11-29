/**
 * Mila's browser store (Tech.md 7.2): the conversation in localStorage under
 * `bb:chat:v1` for `persistenceHours` after the last message, read with
 * `useSyncExternalStore`, the same pattern as `lib/cart-store.ts`.
 *
 * - Every storage call is wrapped: with storage blocked the chat still works,
 *   in memory only.
 * - Other tabs follow through the `storage` event. While this tab streams a
 *   turn it ignores their snapshots, then merges by message id at the end.
 * - Writes during a stream are throttled (about 4 a second), so other tabs see
 *   the reply arrive without a write per token (owner, C3 Q4).
 */

import { freshState, interruptStreaming, mergeStates, parseState, reduce, type Action, type ChatState } from "./state";

export const STORAGE_KEY = "bb:chat:v1";
const STREAM_WRITE_MS = 250;

export type StoreOptions = {
  persistenceHours: number;
  requestTimeoutMs: number;
  errorText: string;
};

let options: StoreOptions = { persistenceHours: 24, requestTimeoutMs: 30_000, errorText: "Something went wrong." };
let state: ChatState | undefined;
const listeners = new Set<() => void>();

/** Ids of the turn this tab is streaming; while set, other tabs' snapshots wait. */
let ownTurn: Set<string> | null = null;
/** The latest snapshot another tab wrote during this tab's turn, merged when the turn ends. */
let remoteDuringTurn: ChatState | null = null;
let writeTimer: ReturnType<typeof setTimeout> | null = null;

const SERVER_STATE = freshState(0);

/** Sets the config values the store needs. Call before the first read; repeat calls are cheap. */
export function configure(next: StoreOptions) {
  options = next;
}

function readStorage(): ChatState {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    // Blocked storage (some private windows): start in memory.
  }
  return parseState(raw, {
    now: Date.now(),
    persistenceHours: options.persistenceHours,
    // Our own timeout plus a margin: older than this, no tab is still streaming it.
    staleStreamMs: options.requestTimeoutMs + 5_000,
    errorText: options.errorText,
  });
}

function writeStorage() {
  if (writeTimer) {
    clearTimeout(writeTimer);
    writeTimer = null;
  }
  if (!state) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or blocked: the chat still works for this page view.
  }
}

function notify() {
  listeners.forEach((listener) => listener());
}

function onStorage(event: StorageEvent) {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  if (ownTurn) {
    // Read it now: this tab's own writes will overwrite the key before the turn ends.
    remoteDuringTurn = readStorage();
    return;
  }
  const remote = readStorage();
  // Open or minimized is per tab.
  state = { ...remote, ui: { ...remote.ui, open: state?.ui.open ?? false } };
  notify();
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

export function getSnapshot(): ChatState {
  state ??= readStorage();
  return state;
}

/** The server never has a conversation: it renders the empty widget. */
export const getServerSnapshot = () => SERVER_STATE;

/**
 * Applies an action, tells subscribers, then saves. `throttle` batches writes
 * while a reply streams; the last write always happens.
 */
export function dispatch(action: Action, { throttle = false }: { throttle?: boolean } = {}) {
  const current = getSnapshot();
  const next = reduce(current, action);
  if (next === current) return;
  state = next;
  notify();
  if (!throttle) writeStorage();
  else writeTimer ??= setTimeout(writeStorage, STREAM_WRITE_MS);
}

/** This tab starts streaming the turn with these message ids. */
export function beginTurn(ids: string[]) {
  ownTurn = new Set(ids);
  remoteDuringTurn = null;
}

/** The turn ended: merge anything other tabs wrote meanwhile, then save. */
export function endTurn() {
  const ids = ownTurn;
  ownTurn = null;
  if (ids && remoteDuringTurn && state) {
    state = mergeStates(state, remoteDuringTurn, ids);
    notify();
  }
  remoteDuringTurn = null;
  writeStorage();
}

/** The page is going away mid-stream (reload, closed tab): save the turn as interrupted. */
export function interrupt() {
  if (!state) return;
  state = interruptStreaming(state, options.errorText);
  writeStorage();
}

/** Starts over if the chat expired while the page stayed open. */
export function expireIfStale(now = Date.now()) {
  const current = getSnapshot();
  if (current.messages.length === 0) return;
  if (now - current.updatedAt <= options.persistenceHours * 3_600_000) return;
  state = { ...freshState(now), ui: { ...current.ui, unread: false } };
  notify();
  writeStorage();
}

/** Test helper: forget the in-memory copy so the next read comes from storage. */
export function resetForTests() {
  state = undefined;
  ownTurn = null;
  remoteDuringTurn = null;
  if (writeTimer) clearTimeout(writeTimer);
  writeTimer = null;
}
