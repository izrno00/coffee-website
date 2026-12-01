// The chat wire format (Tech.md 7.3), shared by the browser and the server.
// No `server-only` here: the widget (C3) imports the schema, the event types
// and `readNdjson()`.

import { z } from "zod";
import type { Roast } from "@/lib/business/schema";

// ---------------------------------------------------------------------------
// Request
// ---------------------------------------------------------------------------

/** Hard caps that bound parsing. The configured limits are checked in `lib/chat/limits.ts`. */
export const REQUEST_LIMITS = {
  /** Longest visitor message we parse. Over `chat.maxMessageChars` it is a 400 `too_long`. */
  userTextChars: 4000,
  assistantTextChars: 4000,
  messages: 100,
  pathChars: 300,
  cartLines: 12,
  quantity: 10,
} as const;

const slug = z.string().regex(/^[a-z0-9-]{1,60}$/);

const lineSchema = z.object({
  slug,
  quantity: z.number().int().min(1).max(REQUEST_LIMITS.quantity),
});

/** What the widget records about an assistant message, sent back as `[Website note: …]` lines. */
const notesSchema = z.object({
  /** Slugs shown as product cards. */
  products: z.array(slug).max(6).optional(),
  cartAdded: z.array(lineSchema).max(REQUEST_LIMITS.cartLines).optional(),
  cartUndone: z.boolean().optional(),
  lead: z.enum(["shown", "edited", "sent", "failed"]).optional(),
});

const userMessageSchema = z.object({
  role: z.literal("user"),
  text: z.string().trim().min(1).max(REQUEST_LIMITS.userTextChars),
});

const assistantMessageSchema = z.object({
  role: z.literal("assistant"),
  text: z.string().max(REQUEST_LIMITS.assistantTextChars),
  notes: notesSchema.optional(),
});

export const chatRequestSchema = z.object({
  /** The conversation so far; the last item is the visitor's new message. */
  messages: z
    .array(z.discriminatedUnion("role", [userMessageSchema, assistantMessageSchema]))
    .min(1)
    .max(REQUEST_LIMITS.messages)
    .refine((messages) => messages.at(-1)?.role === "user", "The last message must be from the visitor."),
  context: z.object({
    path: z.string().max(REQUEST_LIMITS.pathChars),
    cart: z.array(lineSchema).max(REQUEST_LIMITS.cartLines),
  }),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;
export type ChatRequestMessage = ChatRequest["messages"][number];
export type AssistantNotes = z.infer<typeof notesSchema>;
export type CartLine = z.infer<typeof lineSchema>;

/** JSON bodies for failures before the stream starts (Tech.md 7.3). */
export type ChatErrorBody =
  | { error: "invalid" | "too_long" }
  /** period "day": the per-IP daily limit, shown with its own copy (C5). */
  | { reason: "rate"; retryAfter?: number; period?: "day" }
  | { reason: "session" }
  | { reason: "verify" };

// ---------------------------------------------------------------------------
// Events: one JSON object per line
// ---------------------------------------------------------------------------

export type ProductCard = {
  slug: string;
  name: string;
  origin: string;
  roast: Roast;
  price: number;
  image: string;
  sizeGrams: number;
};

export type CartAddItem = {
  slug: string;
  name: string;
  /** Bags actually added (after the per-line cap). Always at least 1. */
  quantity: number;
  /** True when fewer bags were added than asked for, because of the per-line cap. */
  capped: boolean;
};

export type LeadDraft = {
  type: string;
  typeLabel: string;
  name: string;
  email: string;
  company: string | null;
  message: string;
  /** Mila's English summary of the conversation, for the team. */
  summary: string;
};

/** Token usage and estimated cost of a turn. Only sent in development (C2, C7). */
export type TurnUsage = {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  costUsd: number;
  /** The model that served the last call, from the API response (C7 checks it). */
  model?: string;
  /** Tool names in call order, including tools that show nothing, like `get_shipping_quote` (C7). */
  tools?: string[];
};

export type ChatEvent =
  | { type: "mode"; value: "ai" | "fallback" }
  | { type: "text"; delta: string }
  | { type: "products"; items: ProductCard[] }
  | { type: "cart_add"; items: CartAddItem[] }
  | { type: "lead_draft"; lead: LeadDraft; mode: "confirm" | "form" }
  | { type: "suggestions"; items: string[] }
  | { type: "limit"; reason: "session" | "rate" | "budget"; message: string; retryAfter?: number }
  | { type: "error"; message: string; retryable: boolean }
  | { type: "done"; usage?: TurnUsage };

export type ChatEventType = ChatEvent["type"];

/** Events that end a turn. Every turn ends with exactly one of them. */
export const TERMINAL_EVENTS: ReadonlySet<ChatEventType> = new Set(["done", "error", "limit"]);

export const isTerminalEvent = (event: ChatEvent) => TERMINAL_EVENTS.has(event.type);

const EVENT_TYPES: ReadonlySet<string> = new Set<ChatEventType>([
  "mode",
  "text",
  "products",
  "cart_add",
  "lead_draft",
  "suggestions",
  "limit",
  "error",
  "done",
]);

/** One event as one NDJSON line, newline included. */
export const encodeEvent = (event: ChatEvent) => `${JSON.stringify(event)}\n`;

/** Parses one line. Blank lines, broken JSON and unknown event types give `null`. */
export function parseEventLine(line: string): ChatEvent | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  try {
    const value: unknown = JSON.parse(trimmed);
    if (
      typeof value === "object" &&
      value !== null &&
      typeof (value as { type?: unknown }).type === "string" &&
      EVENT_TYPES.has((value as { type: string }).type)
    ) {
      return value as ChatEvent;
    }
  } catch {
    // A broken line is skipped; the turn still ends on its terminal event or a read error.
  }
  return null;
}

/**
 * Reads an NDJSON byte stream as events. Handles lines split across chunks,
 * several lines in one chunk, multi-byte characters split across chunks and a
 * last line without a newline.
 */
export async function* readNdjson(stream: ReadableStream<Uint8Array>): AsyncGenerator<ChatEvent> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let newline = buffer.indexOf("\n");
      while (newline !== -1) {
        const event = parseEventLine(buffer.slice(0, newline));
        buffer = buffer.slice(newline + 1);
        if (event) yield event;
        newline = buffer.indexOf("\n");
      }
    }

    buffer += decoder.decode();
    const last = parseEventLine(buffer);
    if (last) yield last;
  } finally {
    reader.releaseLock();
  }
}
