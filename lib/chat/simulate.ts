import "server-only";

import { getConfig } from "@/lib/business/config";
import { getProducts } from "@/lib/business/products";
import { requestStore, type RequestStore } from "./limits";
import { encodeEvent, type ChatEvent } from "./protocol";
import { toProductCard } from "./tools";

/**
 * Development only (C3): `x-chat-simulate` shows every widget state without
 * real failures or API cost. The route honors it only when NODE_ENV is
 * "development"; the replies below are test text, not site copy.
 */
export const SIMULATIONS = [
  "slow",
  "error",
  "rate",
  "session",
  "budget",
  "fallback",
  "verify",
  "hang",
  // C4: rich parts without API cost.
  "cards",
  "cart",
  "lead",
  "lead-form",
  // C6: run through the real route (limits, flag, quick answers), not canned replies.
  "unavailable",
  "transient",
  // C8 failure drills: a cut connection, a broken stream and a server error page...
  "drop",
  "malformed",
  "server-500",
  // ...and, through the real route, an Upstash outage and a tripped spend guard.
  "upstash-down",
  "spend-guard",
] as const;
export type Simulation = (typeof SIMULATIONS)[number];

/**
 * Simulations the route runs itself through its normal path (C6, C8):
 * - "fallback": quick answers mode, as when the key is missing;
 * - "unavailable": the model call fails with a 401, so the route sets the
 *   10-minute "AI unavailable" flag and answers in quick answers mode;
 * - "transient": the model call fails with a connection error, so the turn
 *   ends in a retryable error, never quick answers;
 * - "upstash-down": every limit store call fails, so each one falls back to
 *   memory with a warning log, and the turn runs normally (a real model call);
 * - "spend-guard": the spend totals read as over budget, so the real guard
 *   sends the turn to quick answers mode without calling the model.
 */
export const ROUTE_SIMULATIONS: ReadonlySet<Simulation> = new Set([
  "fallback",
  "unavailable",
  "transient",
  "upstash-down",
  "spend-guard",
]);

export function parseSimulation(value: string | null): Simulation | null {
  return (SIMULATIONS as readonly string[]).includes(value ?? "") ? (value as Simulation) : null;
}

/**
 * Development only (C8 drills): the limit store as it behaves during an
 * Upstash outage, or with the spend guard tripped. `null` for every other
 * simulation, so the route uses the real store.
 */
export function drillStore(simulation: Simulation | null, real: () => RequestStore = () => requestStore()): RequestStore | null {
  if (simulation === "upstash-down") {
    const down = () => Promise.reject(new Error("Simulated Upstash outage (x-chat-simulate)"));
    return requestStore({ kind: "upstash", window: down, increment: down, decrement: down, ttl: down, addFloat: down, getFloat: down });
  }
  if (simulation === "spend-guard") {
    // Only the spend totals are read with getFloat (lib/chat/budget.ts).
    // Object.create, not a spread: the memory store's methods live on its prototype.
    return Object.assign(Object.create(real()) as RequestStore, { getFloat: async () => Number.POSITIVE_INFINITY });
  }
  return null;
}

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted) return resolve();
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), resolve()), { once: true });
  });

function demoReply() {
  const [a, b] = getProducts();
  return [
    "*(Simulated reply, no API call.)* Here's a **quick** look at two coffees:",
    "",
    `- [${a.name}](/shop/${a.slug}): ${a.origin}, ${a.roast} roast`,
    `- [${b.name}](/shop/${b.slug}): ${b.origin}, ${b.roast} roast`,
    "",
    "1. Grind medium-coarse",
    "2. Steep for _four_ minutes",
    "",
    "More on [brewing](/about) or https://example.com/a-very-long-link-that-should-wrap-inside-the-bubble-nicely",
  ].join("\n");
}

const json = (status: number, body: unknown, retryAfter?: number) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", ...(retryAfter ? { "Retry-After": String(retryAfter) } : {}) },
  });

export function simulate(kind: Simulation, signal: AbortSignal): Response {
  const { bot } = getConfig();
  if (kind === "rate") return json(429, { reason: "rate", retryAfter: 40 }, 40);
  if (kind === "session") return json(429, { reason: "session" });
  if (kind === "verify") return json(403, { reason: "verify" });
  if (kind === "server-500") {
    // A crashed function or a proxy error page: not JSON, not a stream.
    return new Response("<!doctype html><title>500</title><h1>Internal Server Error</h1>", {
      status: 500,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: ChatEvent) => {
        if (!signal.aborted) controller.enqueue(encoder.encode(encodeEvent(event)));
      };
      const streamText = async (text: string, ms: number) => {
        for (const word of text.match(/\S+\s*/g) ?? []) {
          if (signal.aborted) return;
          emit({ type: "text", delta: word });
          await wait(ms, signal);
        }
      };

      emit({ type: "mode", value: "ai" });
      switch (kind) {
        case "slow":
          await wait(2500, signal);
          await streamText(demoReply(), 60);
          emit({ type: "done" });
          break;
        case "error":
          await wait(800, signal);
          await streamText("Let me check that for you. Our roast days are", 80);
          emit({ type: "error", message: bot.messages.error, retryable: true });
          break;
        case "budget":
          await wait(500, signal);
          emit({ type: "limit", reason: "budget", message: bot.messages.budget });
          break;
        case "cards":
          await wait(600, signal);
          emit({ type: "products", items: ["tamale", "guji-morning"].map(toProductCard) });
          await streamText("*(Simulated reply, no API call.)* Both are light and fruity. **Tamale** is the brighter one.", 40);
          emit({ type: "suggestions", items: ["Which one is better for pour-over?", "Do you have a decaf?", "Add Tamale to my cart"] });
          emit({ type: "done" });
          break;
        case "cart":
          await wait(500, signal);
          // The widget caps this against the real cart, as with a real reply.
          emit({ type: "cart_add", items: [{ slug: "tamale", name: "Tamale", quantity: 2, capped: false }] });
          await streamText("*(Simulated reply.)* Done, two bags of Tamale are in your cart.", 40);
          emit({ type: "suggestions", items: ["How far am I from free shipping?", "When will it arrive?"] });
          emit({ type: "done" });
          break;
        case "lead":
        case "lead-form": {
          await wait(500, signal);
          const types = getConfig().leads.types;
          emit({
            type: "lead_draft",
            mode: kind === "lead" ? "confirm" : "form",
            lead:
              kind === "lead"
                ? {
                    type: "wholesale",
                    typeLabel: types.find((type) => type.id === "wholesale")!.label,
                    name: "Sam Rivera",
                    email: "sam@corner-cafe.example",
                    company: "Corner Café",
                    message: "We'd like to serve your coffee at our café, about 10 kg a month.",
                    summary: "Café owner asking about wholesale beans, roughly 10 kg per month, for espresso and filter.",
                  }
                : { type: "other", typeLabel: types.find((type) => type.id === "other")!.label, name: "", email: "", company: null, message: "", summary: "" },
          });
          await streamText("*(Simulated reply.)* Here's what I'll pass to the team. Check it and press Send when it looks right.", 40);
          emit({ type: "done" });
          break;
        }
        case "hang":
          // Never ends: the widget's request timeout must end the turn.
          await wait(10 * 60_000, signal);
          break;
        case "drop":
          // The connection dies mid-reply: the widget keeps the partial text and offers Retry.
          await wait(500, signal);
          await streamText("*(Simulated reply.)* Our roast days are Monday and", 80);
          controller.error(new TypeError("Simulated network drop (x-chat-simulate)"));
          return;
        case "malformed":
          // Broken lines are skipped and the stream ends without done, error or limit.
          await wait(500, signal);
          await streamText("*(Simulated reply.)* Here is the first half", 80);
          if (!signal.aborted) controller.enqueue(encoder.encode('{"type":"text","delta":\n<!doctype html>\n{"type":"surprise"}\n'));
          break;
        default:
          // ROUTE_SIMULATIONS never reach this function.
          emit({ type: "error", message: bot.messages.error, retryable: false });
          break;
      }
      try {
        controller.close();
      } catch {
        // Already closed by a cancel.
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
