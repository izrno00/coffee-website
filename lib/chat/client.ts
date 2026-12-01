/**
 * Sends one visitor turn to `/api/chat` and feeds the NDJSON events to the
 * store (Tech.md 7.2, 7.3). Every turn ends in `done`, an error or a limit,
 * never silently: a stream that stops early, a network failure and
 * `requestTimeoutMs` without any event all end in the error state, keeping
 * the partial text.
 */

import { getSnapshot as getCart } from "@/lib/cart-store";
import { addedItems, applyCartAdd, type CartOps } from "./cart";
import { leadNote } from "./lead";
import { readNdjson, REQUEST_LIMITS, type AssistantNotes, type ChatErrorBody, type ChatRequest } from "./protocol";
import * as store from "./store";
import { messageText, retryableText, type AssistantMessage, type ChatMessage, type LimitState, type NoticeKind } from "./state";
import { formatWait } from "./time";

export type ClientSettings = {
  maxMessageChars: number;
  maxUserMessagesPerSession: number;
  requestTimeoutMs: number;
  messages: {
    error: string;
    rateLimited: string;
    sessionCap: string;
    budget: string;
    verifyFailed: string;
    dailyLimit: string;
  };
  /** The visitor's cart, for Mila's `cart_add` events (C4). */
  cart: CartOps;
};

/** localStorage key for the dev-only `x-chat-simulate` value (owner removed the menu, 2026-12-01: set it in the browser console). */
export const SIMULATE_KEY = "bb:chat:simulate";

let settings: ClientSettings | null = null;
let current: { controller: AbortController; id: string } | null = null;

export function configureClient(next: ClientSettings) {
  settings = next;
}

/** `crypto.randomUUID` only exists in secure contexts (not on a phone over the LAN IP). */
export function newId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export const isTurnRunning = () => current !== null;

/** Stops the turn in flight, for example on Start over. */
export function abortTurn() {
  current?.controller.abort();
}

/** What the widget showed and the visitor did in one reply, sent back as `[Website note: …]` lines (C4). */
export function notesFor(message: AssistantMessage): AssistantNotes | undefined {
  const notes: AssistantNotes = {};
  const slugs = message.parts.flatMap((part) => (part.type === "products" ? part.items.map((item) => item.slug) : []));
  if (slugs.length) notes.products = [...new Set(slugs)].slice(0, 6);
  const added = message.parts.flatMap((part) =>
    part.type === "cart_add" ? addedItems(part.items).map(({ slug, quantity }) => ({ slug, quantity })) : [],
  );
  if (added.length) notes.cartAdded = added.slice(0, REQUEST_LIMITS.cartLines);
  if (message.parts.some((part) => part.type === "cart_add" && part.undone && addedItems(part.items).length)) {
    notes.cartUndone = true;
  }
  const lead = message.parts.findLast((part) => part.type === "lead");
  if (lead) notes.lead = leadNote(lead.status, lead.edited);
  return Object.keys(notes).length ? notes : undefined;
}

/**
 * The text history the server expects (Tech.md 7.2). Turns that failed or
 * only hold a notice are left out, so the model never sees a visitor message
 * without its reply.
 */
export function buildHistory(messages: ChatMessage[]): ChatRequest["messages"] {
  const history: ChatRequest["messages"] = [];
  for (let i = 0; i < messages.length; i++) {
    const message = messages[i];
    if (message.role !== "user") continue;
    const reply = messages[i + 1];
    if (reply?.role !== "assistant" || reply.status !== "done") continue;
    const text = messageText(reply).trim().slice(0, REQUEST_LIMITS.assistantTextChars);
    const notes = notesFor(reply);
    // A reply with only cards or a lead card still counts: its notes say what happened.
    if (!text && !notes) continue;
    history.push({ role: "user", text: message.text });
    history.push({ role: "assistant", text, ...(notes ? { notes } : {}) });
  }
  return history;
}

function cartContext() {
  return getCart()
    .slice(0, REQUEST_LIMITS.cartLines)
    .map(({ slug, quantity }) => ({ slug, quantity: Math.min(quantity, REQUEST_LIMITS.quantity) }));
}

function simulateHeader(): Record<string, string> {
  if (process.env.NODE_ENV !== "development") return {};
  try {
    const value = window.localStorage.getItem(SIMULATE_KEY);
    return value ? { "x-chat-simulate": value } : {};
  } catch {
    return {};
  }
}

function fail(id: string, kind: NoticeKind, text: string, extra: { retryable?: boolean; limit?: LimitState } = {}) {
  store.dispatch({
    type: "fail",
    id,
    notice: { kind, text, ...(extra.retryable !== undefined ? { retryable: extra.retryable } : {}) },
    ...(extra.limit ? { limit: extra.limit } : {}),
    now: Date.now(),
  });
}

/** Maps a failure before the stream (400, 403, 429, 5xx) to the same notices as the stream. */
async function handleHttpError(id: string, response: Response, s: ClientSettings) {
  let body: Partial<ChatErrorBody> & { retryAfter?: number } = {};
  try {
    body = await response.json();
  } catch {
    // Not JSON (a proxy error page, for example): treat as a plain error.
  }
  const reason = "reason" in body ? body.reason : undefined;

  if (response.status === 429 && reason === "rate") {
    const seconds = Number(body.retryAfter ?? response.headers.get("Retry-After") ?? 60) || 60;
    // The per-IP daily limit has its own copy and the Contact link (C5); both pause sending with a countdown.
    const daily = "period" in body && body.period === "day";
    const template = daily ? s.messages.dailyLimit : s.messages.rateLimited;
    fail(id, daily ? "daily" : "rate", template.replace("{retryAfter}", formatWait(seconds)), {
      limit: { reason: "rate", until: Date.now() + seconds * 1000 },
    });
  } else if (response.status === 429 && reason === "session") {
    fail(id, "session", s.messages.sessionCap, { limit: { reason: "session" } });
  } else if (response.status === 403) {
    fail(id, "verify", s.messages.verifyFailed);
  } else {
    // 400 means our own request was wrong, so sending it again won't help.
    fail(id, "error", s.messages.error, { retryable: response.status !== 400 });
  }
}

/**
 * Sends `text` as the visitor's next message. With `retry`, the failed reply
 * at the end is removed and the last visitor message is sent again without
 * counting twice.
 */
export async function sendTurn(text: string, { retry = false }: { retry?: boolean } = {}) {
  const s = settings;
  if (!s || current) return;

  store.expireIfStale();
  const before = store.getSnapshot();
  let userText = text.trim().slice(0, s.maxMessageChars);
  if (retry) {
    const last = retryableText(before);
    if (!last) return;
    userText = last;
    store.dispatch({ type: "retry" });
  }
  if (!userText) return;
  if (!retry && before.sent >= s.maxUserMessagesPerSession) return;

  const now = Date.now();
  const assistantId = newId();
  const user = retry ? undefined : ({ id: newId(), role: "user", text: userText, createdAt: now } as const);

  // The controller exists before the store update, so the composer reads "Sending…" from the first render.
  const controller = new AbortController();
  current = { controller, id: assistantId };
  store.beginTurn(user ? [user.id, assistantId] : [assistantId]);
  store.dispatch({
    type: "send",
    ...(user ? { user } : {}),
    assistant: {
      id: assistantId,
      role: "assistant",
      parts: [],
      source: store.getSnapshot().mode,
      status: "streaming",
      createdAt: now + 1,
    },
    now,
  });

  let timer: ReturnType<typeof setTimeout> | undefined;
  const armTimeout = () => {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), s.requestTimeoutMs);
  };
  const onPageHide = () => store.interrupt();
  window.addEventListener("pagehide", onPageHide);
  armTimeout();

  let ended = false;
  try {
    const messages = buildHistory(store.getSnapshot().messages.slice(0, -2));
    messages.push({ role: "user", text: userText });
    const body: ChatRequest = { messages, context: { path: window.location.pathname, cart: cartContext() } };

    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...simulateHeader() },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!response.ok || !response.body) {
      await handleHttpError(assistantId, response, s);
      ended = true;
    } else {
      for await (const event of readNdjson(response.body)) {
        armTimeout();
        const terminal = event.type === "done" || event.type === "error" || event.type === "limit";
        if (event.type === "limit" && event.message.includes("{retryAfter}")) {
          event.message = event.message.replace("{retryAfter}", formatWait(event.retryAfter ?? 60));
        }
        if (event.type === "cart_add") {
          // Added here, once, the moment it arrives; the stored part records what happened (C4).
          const items = applyCartAdd(event.items, s.cart);
          store.dispatch({ type: "cart_applied", id: assistantId, items, now: Date.now() });
          continue;
        }
        store.dispatch({ type: "event", id: assistantId, event, now: Date.now() }, { throttle: !terminal });
        if (terminal) {
          ended = true;
          break;
        }
      }
    }
  } catch {
    // Network failure, a timeout or Start over: handled below.
  } finally {
    clearTimeout(timer);
    window.removeEventListener("pagehide", onPageHide);
    // No terminal event: a cut stream, a network error, the timeout or Start over
    // (then the message is already gone and this does nothing).
    if (!ended) fail(assistantId, "error", s.messages.error, { retryable: true });

    // Cleared before the last store updates, so a send right after the turn isn't dropped.
    current = null;
    store.endTurn();
    afterTurn(s);
  }
}

/** Unread dot and the client-side session cap, once a turn has ended. */
function afterTurn(s: ClientSettings) {
  const state = store.getSnapshot();
  if (!state.ui.open) store.dispatch({ type: "ui", patch: { unread: true } });
  if (state.sent >= s.maxUserMessagesPerSession && state.limit?.reason !== "session") {
    const now = Date.now();
    store.dispatch({
      type: "notice",
      message: {
        id: newId(),
        role: "assistant",
        parts: [{ type: "notice", kind: "session", text: s.messages.sessionCap }],
        source: state.mode,
        status: "done",
        createdAt: now,
      },
      limit: { reason: "session" },
      now,
    });
  }
}
