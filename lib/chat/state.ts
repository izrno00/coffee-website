// Mila's client-side conversation state (Tech.md 7.2): the shape kept in
// localStorage, the reducer that applies stream events, and the helpers for
// expiry and tab sync. Pure functions only, so they're unit tested in Node.
// Types only from protocol.ts: zod must stay out of the launcher's chunk.

import type { AppliedCartItem } from "./cart";
import type { LeadStatus } from "./lead";
import type { ChatEvent, LeadDraft, ProductCard } from "./protocol";

export const STATE_VERSION = 1;

/**
 * How long sending pauses after a budget limit that names no wait. Since C6
 * the server answers in quick answers mode instead and no longer sends a
 * budget limit; this stays as a safety net for an older server version.
 */
export const BUDGET_PAUSE_MS = 10 * 60_000;

export type Mode = "ai" | "fallback";

/** Why a notice shows in Mila's message. "offline" is live state and is shown in the composer. */
/** "daily": the per-IP daily limit (C5), a rate limit with the Contact link. */
export type NoticeKind = "error" | "rate" | "daily" | "session" | "budget" | "verify";

export type Part =
  | { type: "text"; text: string }
  | { type: "products"; items: ProductCard[] }
  /**
   * A cart change from Mila. The streaming tab adds the bags before the part
   * exists, so a stored part is always `applied` and a reload or tab sync never
   * adds again (C4). `items` hold what was really added.
   */
  | { type: "cart_add"; items: AppliedCartItem[]; applied: true; undone?: boolean }
  /** `lead` holds the visitor's saved edits; `status` the send state (C4). */
  | { type: "lead"; lead: LeadDraft; mode: "confirm" | "form"; status?: LeadStatus; edited?: boolean }
  | { type: "notice"; kind: NoticeKind; text: string; retryable?: boolean };

export type UserMessage = { id: string; role: "user"; text: string; createdAt: number };

export type AssistantMessage = {
  id: string;
  role: "assistant";
  parts: Part[];
  suggestions?: string[];
  source: Mode;
  status: "streaming" | "done" | "error";
  createdAt: number;
};

export type ChatMessage = UserMessage | AssistantMessage;

export type LimitState = {
  reason: "session" | "rate" | "budget";
  /** Epoch ms when sending is allowed again. Absent: until the chat expires. */
  until?: number;
};

export type ChatState = {
  v: typeof STATE_VERSION;
  /** Last change to the conversation. The chat expires `persistenceHours` after it. */
  updatedAt: number;
  messages: ChatMessage[];
  ui: { open: boolean; greeted: boolean; unread: boolean };
  mode: Mode;
  limit: LimitState | null;
  /**
   * Visitor messages sent in this chat session. Start over keeps it, so the
   * client-side cap isn't lifted by clearing the view (owner, C3 Q3).
   */
  sent: number;
};

export function freshState(now: number): ChatState {
  return {
    v: STATE_VERSION,
    updatedAt: now,
    messages: [],
    ui: { open: false, greeted: false, unread: false },
    mode: "ai",
    limit: null,
    sent: 0,
  };
}

// ---------------------------------------------------------------------------
// Reading stored data (hand-written checks: no zod in this chunk)
// ---------------------------------------------------------------------------

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function isMessage(value: unknown): value is ChatMessage {
  if (!isObject(value) || typeof value.id !== "string" || typeof value.createdAt !== "number") return false;
  if (value.role === "user") return typeof value.text === "string";
  if (value.role !== "assistant") return false;
  return (
    Array.isArray(value.parts) &&
    value.parts.every((part) => isObject(part) && typeof part.type === "string") &&
    (value.source === "ai" || value.source === "fallback") &&
    (value.status === "streaming" || value.status === "done" || value.status === "error")
  );
}

function isLimit(value: unknown): value is LimitState {
  return (
    isObject(value) &&
    (value.reason === "session" || value.reason === "rate" || value.reason === "budget") &&
    (value.until === undefined || typeof value.until === "number")
  );
}

export type ParseOptions = {
  now: number;
  persistenceHours: number;
  /** A message still "streaming" with no change for this long belongs to a tab that's gone. */
  staleStreamMs: number;
  errorText: string;
};

/**
 * Turns stored JSON into state. Corrupt data, an unknown version or a chat
 * older than `persistenceHours` start fresh.
 */
export function parseState(raw: string | null, options: ParseOptions): ChatState {
  const fresh = freshState(options.now);
  if (!raw) return fresh;

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return fresh;
  }
  if (!isObject(data) || data.v !== STATE_VERSION || typeof data.updatedAt !== "number") return fresh;
  if (options.now - data.updatedAt > options.persistenceHours * 3_600_000) return fresh;
  if (!Array.isArray(data.messages) || !data.messages.every(isMessage)) return fresh;

  const ui = isObject(data.ui) ? data.ui : {};
  const state: ChatState = {
    v: STATE_VERSION,
    updatedAt: data.updatedAt,
    messages: data.messages,
    ui: { open: ui.open === true, greeted: ui.greeted === true, unread: ui.unread === true },
    mode: data.mode === "fallback" ? "fallback" : "ai",
    limit: isLimit(data.limit) ? data.limit : null,
    sent: typeof data.sent === "number" && data.sent >= 0 ? Math.floor(data.sent) : 0,
  };

  // A turn whose tab was closed or reloaded mid-stream: end it as an error.
  const settled = resetSendingLeads(state);
  if (options.now - settled.updatedAt > options.staleStreamMs) return interruptStreaming(settled, options.errorText);
  return settled;
}

/**
 * A lead card caught in "sending" by a reload comes back ready to send
 * (owner, C4 Q9). In demo mode nothing was sent; for real delivery the result
 * is unknown, and sending again is the safer side for the visitor.
 */
function resetSendingLeads(state: ChatState): ChatState {
  const sending = (m: ChatMessage) =>
    m.role === "assistant" && m.parts.some((part) => part.type === "lead" && part.status === "sending");
  if (!state.messages.some(sending)) return state;
  return {
    ...state,
    messages: state.messages.map((m) =>
      m.role === "assistant" && sending(m)
        ? {
            ...m,
            parts: m.parts.map((part) =>
              part.type === "lead" && part.status === "sending" ? { ...part, status: "idle" } : part,
            ),
          }
        : m,
    ),
  };
}

/** Ends any streaming message in the error state, keeping its partial text. */
export function interruptStreaming(state: ChatState, errorText: string): ChatState {
  if (!state.messages.some((m) => m.role === "assistant" && m.status === "streaming")) return state;
  return {
    ...state,
    messages: state.messages.map((m) =>
      m.role === "assistant" && m.status === "streaming"
        ? { ...m, status: "error", parts: [...m.parts, { type: "notice", kind: "error", text: errorText, retryable: true }] }
        : m,
    ),
  };
}

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

export type Action =
  /** The visitor sends (or retries) a message. `user` is absent on a retry. */
  | { type: "send"; user?: UserMessage; assistant: AssistantMessage; now: number }
  /** One stream event for the assistant message `id`. */
  | { type: "event"; id: string; event: ChatEvent; now: number }
  /** The turn failed before or outside the stream (HTTP error, network, timeout). */
  | {
      type: "fail";
      id: string;
      notice: { kind: NoticeKind; text: string; retryable?: boolean };
      limit?: LimitState;
      now: number;
    }
  /** Removes the failed assistant reply at the end, so the last visitor message can be sent again. */
  | { type: "retry" }
  /** Start over: clears the conversation, keeps the limit and the sent count. */
  | { type: "clear"; now: number }
  | { type: "ui"; patch: Partial<ChatState["ui"]> }
  /** Appends a standalone notice from Mila (the client-side session cap). */
  | { type: "notice"; message: AssistantMessage; limit?: LimitState; now: number }
  /** Mila's `cart_add` event after this tab added the bags (`lib/chat/cart.ts`). */
  | { type: "cart_applied"; id: string; items: AppliedCartItem[]; now: number }
  /** The visitor pressed Undo on the cart chip at `part` of message `id`. */
  | { type: "cart_undo"; id: string; part: number; now: number }
  /** The lead card at `part` changed: saved edits or a new send state. */
  | {
      type: "lead_update";
      id: string;
      part: number;
      patch: { lead?: LeadDraft; status?: LeadStatus; edited?: true };
      now: number;
    };

function updateAssistant(
  state: ChatState,
  id: string,
  now: number,
  update: (message: AssistantMessage) => AssistantMessage,
): ChatState {
  let found = false;
  const messages = state.messages.map((m) => {
    if (m.id !== id || m.role !== "assistant") return m;
    found = true;
    return update(m);
  });
  return found ? { ...state, messages, updatedAt: now } : state;
}

/** Changes the part at `index` of message `id`, if it is of `type`. */
function updatePart<T extends Part["type"]>(
  state: ChatState,
  id: string,
  index: number,
  type: T,
  now: number,
  update: (part: Extract<Part, { type: T }>) => Extract<Part, { type: T }>,
): ChatState {
  const message = state.messages.find((m): m is AssistantMessage => m.id === id && m.role === "assistant");
  const part = message?.parts[index];
  if (!message || part?.type !== type) return state;
  const next = update(part as Extract<Part, { type: T }>);
  if (next === part) return state;
  return updateAssistant(state, id, now, (m) => ({
    ...m,
    parts: m.parts.map((p, i) => (i === index ? next : p)),
  }));
}

function appendText(parts: Part[], delta: string): Part[] {
  const last = parts.at(-1);
  if (last?.type === "text") return [...parts.slice(0, -1), { type: "text", text: last.text + delta }];
  return [...parts, { type: "text", text: delta }];
}

function applyEvent(message: AssistantMessage, event: ChatEvent): AssistantMessage {
  switch (event.type) {
    case "mode":
      return { ...message, source: event.value };
    case "text":
      return event.delta ? { ...message, parts: appendText(message.parts, event.delta) } : message;
    case "products":
      return { ...message, parts: [...message.parts, { type: "products", items: event.items }] };
    case "cart_add":
      // Never stored as is: the client adds the bags and sends `cart_applied` instead.
      return message;
    case "lead_draft":
      return { ...message, parts: [...message.parts, { type: "lead", lead: event.lead, mode: event.mode }] };
    case "suggestions":
      return { ...message, suggestions: event.items };
    case "limit":
      return {
        ...message,
        status: "done",
        parts: [...message.parts, { type: "notice", kind: event.reason, text: event.message }],
      };
    case "error":
      return {
        ...message,
        status: "error",
        parts: [...message.parts, { type: "notice", kind: "error", text: event.message, retryable: event.retryable }],
      };
    case "done":
      return { ...message, status: "done" };
  }
}

export function reduce(state: ChatState, action: Action): ChatState {
  switch (action.type) {
    case "send": {
      const messages = action.user
        ? [...state.messages, action.user, action.assistant]
        : [...state.messages, action.assistant];
      // An expired rate limit is cleared by the next send.
      const limit = state.limit?.until !== undefined && state.limit.until <= action.now ? null : state.limit;
      return {
        ...state,
        messages,
        limit,
        sent: action.user ? state.sent + 1 : state.sent,
        updatedAt: action.now,
      };
    }

    case "event": {
      const { event } = action;
      let next = updateAssistant(state, action.id, action.now, (m) => applyEvent(m, event));
      if (event.type === "mode") next = { ...next, mode: event.value };
      if (event.type === "limit") {
        const waitMs = event.retryAfter
          ? event.retryAfter * 1000
          : event.reason === "budget"
            ? BUDGET_PAUSE_MS
            : undefined;
        next = {
          ...next,
          limit: { reason: event.reason, ...(waitMs ? { until: action.now + waitMs } : {}) },
        };
      }
      return next;
    }

    case "fail": {
      const next = updateAssistant(state, action.id, action.now, (m) =>
        m.status !== "streaming"
          ? m
          : {
              ...m,
              status: action.notice.kind === "error" || action.notice.kind === "verify" ? "error" : "done",
              parts: [...m.parts, { type: "notice", ...action.notice }],
            },
      );
      return action.limit ? { ...next, limit: action.limit } : next;
    }

    case "retry": {
      const last = state.messages.at(-1);
      if (last?.role !== "assistant" || last.status === "streaming") return state;
      return { ...state, messages: state.messages.slice(0, -1) };
    }

    case "clear":
      return { ...state, messages: [], updatedAt: action.now, ui: { ...state.ui, unread: false } };

    case "ui":
      return { ...state, ui: { ...state.ui, ...action.patch } };

    case "notice":
      return {
        ...state,
        messages: [...state.messages, action.message],
        limit: action.limit ?? state.limit,
        updatedAt: action.now,
      };

    case "cart_applied":
      return updateAssistant(state, action.id, action.now, (m) => ({
        ...m,
        parts: [...m.parts, { type: "cart_add", items: action.items, applied: true }],
      }));

    case "cart_undo":
      return updatePart(state, action.id, action.part, "cart_add", action.now, (part) =>
        part.undone ? part : { ...part, undone: true },
      );

    case "lead_update":
      return updatePart(state, action.id, action.part, "lead", action.now, (part) => {
        // A sent card is final.
        if (part.status === "sent") return part;
        return { ...part, ...action.patch };
      });
  }
}

// ---------------------------------------------------------------------------
// Derived values
// ---------------------------------------------------------------------------

export const isStreaming = (state: ChatState) =>
  state.messages.some((m) => m.role === "assistant" && m.status === "streaming");

/** The limit that still blocks sending at `now`, if any. */
export function activeLimit(state: ChatState, now: number): LimitState | null {
  const { limit } = state;
  if (!limit) return null;
  if (limit.until !== undefined && limit.until <= now) return null;
  return limit;
}

export const messageText = (message: AssistantMessage) =>
  message.parts
    .filter((part): part is Extract<Part, { type: "text" }> => part.type === "text")
    .map((part) => part.text)
    .join("\n\n");

/** The last visitor message whose reply failed, for Retry. */
export function retryableText(state: ChatState): string | null {
  const last = state.messages.at(-1);
  const before = state.messages.at(-2);
  if (last?.role !== "assistant" || last.status !== "error" || before?.role !== "user") return null;
  return before.text;
}

// ---------------------------------------------------------------------------
// Tab sync
// ---------------------------------------------------------------------------

/**
 * Merges another tab's snapshot into this tab's state after this tab's turn
 * ended. Messages come from `remote`, except `ownIds` (the turn this tab
 * streamed), where this tab's copy wins and is added back if missing. Open or
 * minimized stays per tab (owner, C3).
 */
export function mergeStates(local: ChatState, remote: ChatState, ownIds: ReadonlySet<string>): ChatState {
  const mine = new Map(local.messages.filter((m) => ownIds.has(m.id)).map((m) => [m.id, m]));
  const messages = remote.messages.map((m) => {
    const own = mine.get(m.id);
    if (own) mine.delete(m.id);
    return own ?? m;
  });
  messages.push(...[...mine.values()].sort((a, b) => a.createdAt - b.createdAt));

  return {
    ...remote,
    messages,
    updatedAt: Math.max(local.updatedAt, remote.updatedAt),
    ui: {
      open: local.ui.open,
      greeted: local.ui.greeted || remote.ui.greeted,
      unread: local.ui.unread || remote.ui.unread,
    },
    mode: local.mode,
    limit: local.limit ?? remote.limit,
    sent: Math.max(local.sent, remote.sent),
  };
}
