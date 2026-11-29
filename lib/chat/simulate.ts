import "server-only";

import { getConfig } from "@/lib/business/config";
import { getProducts } from "@/lib/business/products";
import { encodeEvent, type ChatEvent } from "./protocol";

/**
 * Development only (C3): `x-chat-simulate` shows every widget state without
 * real failures or API cost. The route honors it only when NODE_ENV is
 * "development"; the replies below are test text, not site copy.
 */
export const SIMULATIONS = ["slow", "error", "rate", "session", "budget", "fallback", "verify", "hang"] as const;
export type Simulation = (typeof SIMULATIONS)[number];

export function parseSimulation(value: string | null): Simulation | null {
  return (SIMULATIONS as readonly string[]).includes(value ?? "") ? (value as Simulation) : null;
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

      emit({ type: "mode", value: kind === "fallback" ? "fallback" : "ai" });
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
        case "fallback":
          await wait(400, signal);
          await streamText(`${bot.messages.fallbackIntro}\n\n*(Simulated quick answers reply.)*`, 30);
          emit({ type: "done" });
          break;
        case "hang":
          // Never ends: the widget's request timeout must end the turn.
          await wait(10 * 60_000, signal);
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
