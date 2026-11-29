import { getConfig } from "@/lib/business/config";
import { runTurn, type TurnSummary } from "@/lib/chat/engine";
import { describeError, errorToEvent } from "@/lib/chat/errors";
import { checkRequest, clientIp, createBurstLimiter } from "@/lib/chat/limits";
import { chatRequestSchema, encodeEvent, type ChatErrorBody, type ChatEvent } from "@/lib/chat/protocol";
import { parseSimulation, simulate } from "@/lib/chat/simulate";

// POST /api/chat: Mila's streaming endpoint (Tech.md 7). NDJSON events, one per line.
// No `runtime` export: with cacheComponents on, route handlers run on Node by default.
export const maxDuration = 60;

const isDev = process.env.NODE_ENV !== "production";

/** Per-instance burst limiter (C5 moves it to Upstash). */
const burst = createBurstLimiter(getConfig().chat.limits.ipBurstPerMinute);

const json = (status: number, body: ChatErrorBody, retryAfter?: number) =>
  Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...(retryAfter ? { "Retry-After": String(retryAfter) } : {}),
    },
  });

export async function POST(request: Request) {
  const config = getConfig();

  // 1. Parse and validate.
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: "invalid" });
  }
  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) return json(400, { error: "invalid" });
  const chatRequest = parsed.data;

  // Development only: show a widget state without real failures or API cost (C3).
  if (process.env.NODE_ENV === "development") {
    const simulation = parseSimulation(request.headers.get("x-chat-simulate"));
    if (simulation) return simulate(simulation, request.signal);
  }

  // 2. Length, history and session cap, then the per-IP burst limit.
  const failure = checkRequest(chatRequest, config.chat);
  if (failure) return json(failure.status, failure.body, failure.retryAfter);

  const retryAfter = burst.take(clientIp(request.headers));
  if (retryAfter !== null) return json(429, { reason: "rate", retryAfter }, retryAfter);

  // 3. Stream the turn. Every turn ends with exactly one done, error or limit.
  const encoder = new TextEncoder();
  const abort = new AbortController();
  request.signal.addEventListener("abort", () => abort.abort(), { once: true });

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const startedAt = Date.now();
      let firstTextAt: number | null = null;

      const emit = (event: ChatEvent) => {
        if (!open) return;
        if (event.type === "text" && firstTextAt === null) firstTextAt = Date.now();
        try {
          controller.enqueue(encoder.encode(encodeEvent(event)));
        } catch {
          open = false; // The visitor has gone; nothing more to send.
        }
      };

      let summary: TurnSummary | undefined;
      emit({ type: "mode", value: "ai" });

      try {
        if (!process.env.ANTHROPIC_API_KEY) {
          // Until C6 (quick answers mode), a missing key reads as the AI being unavailable.
          emit({ type: "limit", reason: "budget", message: config.bot.messages.budget });
        } else {
          summary = await runTurn({
            messages: chatRequest.messages,
            context: chatRequest.context,
            emit,
            signal: abort.signal,
            onSummary: (value) => (summary = value),
          });
          emit({ type: "done", ...(isDev ? { usage: summary.usage } : {}) });
        }
      } catch (error) {
        const event = errorToEvent(error, {
          error: config.bot.messages.error,
          budget: config.bot.messages.budget,
        });
        if (event) {
          if (event.type === "error" && !event.retryable) console.error(`[chat] ${describeError(error)}`);
          else if (isDev) console.warn(`[chat] ${describeError(error)}`);
          emit(event);
        } else {
          // Aborted: the visitor closed the chat or the script was stopped. Still end the turn.
          emit({ type: "error", message: config.bot.messages.error, retryable: true });
        }
      } finally {
        if (isDev) {
          const ttft = firstTextAt === null ? "none" : `${firstTextAt - startedAt}ms`;
          console.info(
            `[chat] turn calls=${summary?.calls ?? 0} tools=[${summary?.tools.join(",") ?? ""}] ` +
              `stop=${summary?.stopReason ?? "none"} ttft=${ttft} total=${Date.now() - startedAt}ms ` +
              `cost=$${summary?.usage.costUsd.toFixed(4) ?? "0"}${abort.signal.aborted ? " aborted" : ""}`,
          );
        }
        if (open) {
          open = false;
          try {
            controller.close();
          } catch {
            // Already closed by a cancel.
          }
        }
      }
    },
    cancel() {
      // The reader went away (for example the visitor navigated): stop the model call.
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      // no-transform: Next's gzip compression (and proxies) would otherwise hold small
      // writes back, so text deltas arrived in one burst at the end (measured in C2).
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
