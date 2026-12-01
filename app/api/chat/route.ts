import { timingSafeEqual } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { checkBotId } from "botid/server";
import { after } from "next/server";
import { getBusinessId, getConfig } from "@/lib/business/config";
import { recordSpend } from "@/lib/chat/budget";
import { runTurn, type StreamModel, type TurnSummary } from "@/lib/chat/engine";
import { classifyError, describeError, errorToEvent } from "@/lib/chat/errors";
import { emitFallback, fallbackTurn } from "@/lib/chat/fallback";
import { checkRequest, limitKeys, requestStore, runChecks, TTL, type RequestStore } from "@/lib/chat/limits";
import { emptyTurnLog, writeTurnLog, type FallbackReason, type TurnLimit } from "@/lib/chat/log";
import { chatRequestSchema, encodeEvent, type ChatErrorBody, type ChatEvent, type ChatRequest } from "@/lib/chat/protocol";
import { clientIp, hashId, resolveSession, sessionSecret } from "@/lib/chat/session";
import { parseSimulation, ROUTE_SIMULATIONS, simulate, type Simulation } from "@/lib/chat/simulate";

// POST /api/chat: Mila's streaming endpoint (Tech.md 7). NDJSON events, one per line.
// No `runtime` export: with cacheComponents on, route handlers run on Node by default.
export const maxDuration = 60;

const isDev = process.env.NODE_ENV !== "production";

type ExtraHeaders = Record<string, string>;

const json = (status: number, body: ChatErrorBody, headers: ExtraHeaders, retryAfter?: number) =>
  Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...(retryAfter ? { "Retry-After": String(retryAfter) } : {}),
      ...headers,
    },
  });

/** The development eval key (C5 section 8). Ignored in production. */
function isEvalRequest(request: Request): boolean {
  const secret = process.env.EVAL_SECRET;
  const given = request.headers.get("x-eval-key");
  if (process.env.NODE_ENV === "production" || !secret || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * How long the "AI unavailable" flag lasts: 10 minutes (Tech.md 7.9). In
 * development `CHAT_UNAVAILABLE_TTL_SEC` can shorten it, to test that AI mode
 * comes back on its own (C6).
 */
function unavailableTtl(): number {
  const override = Number(process.env.CHAT_UNAVAILABLE_TTL_SEC);
  return process.env.NODE_ENV === "development" && override > 0 ? Math.floor(override) : TTL.aiUnavailable;
}

/** Development only: a model call that fails like the real API would, so the real error path runs (C6). */
function failingModel(simulation: Simulation): StreamModel | undefined {
  if (simulation === "unavailable") {
    return () => {
      throw Anthropic.APIError.generate(
        401,
        { type: "error", error: { type: "authentication_error", message: "Simulated (x-chat-simulate)" } },
        "Simulated (x-chat-simulate)",
        new Headers(),
      );
    };
  }
  if (simulation === "transient") {
    return () => {
      throw new Anthropic.APIConnectionError({ message: "Simulated (x-chat-simulate)" });
    };
  }
  return undefined;
}

/**
 * Checks in order, all before the model is called (Tech.md 8.3):
 * 1 BotID, 2 session cookie, 3 zod and lengths, 4 to 8 limits (lib/chat/limits).
 * When the AI can't be used, the turn is answered in quick answers mode (C6, Tech.md 7.9).
 * The log line and the spend are written in `after()`, so they never delay the reply.
 */
export async function POST(request: Request) {
  const startedAt = Date.now();
  const config = getConfig();
  const entry = emptyTurnLog();
  let spend: (() => Promise<void>) | null = null;
  let settle!: () => void;
  const settled = new Promise<void>((resolve) => (settle = resolve));

  after(async () => {
    await settled;
    try {
      await spend?.();
    } catch (error) {
      console.warn(`[chat] spend not recorded: ${describeError(error)}`);
    }
    writeTurnLog(entry);
  });

  /** Ends a request that never streams. */
  const refuse = (response: Response, fields: { limit?: TurnLimit; errorClass?: string } = {}) => {
    entry.status = response.status;
    entry.limit = fields.limit ?? null;
    entry.errorClass = fields.errorClass ?? null;
    entry.totalMs = Date.now() - startedAt;
    settle();
    return response;
  };

  // 1. BotID. Locally every request passes; on Vercel scripted clients are refused.
  try {
    // The bypass only applies in development (BotID ignores it in production) and stops a warning per request.
    const verification = await checkBotId({ developmentOptions: { bypass: "HUMAN" } });
    if (verification.isBot) return refuse(json(403, { reason: "verify" }, {}), { limit: "verify" });
  } catch (error) {
    // The check itself failed (not a bot verdict): let the request through, the limits still apply.
    console.warn(`[chat] BotID check failed: ${describeError(error)}`);
  }

  const encoder = new TextEncoder();
  const streamHeaders = (extra: ExtraHeaders) => ({
    "Content-Type": "application/x-ndjson; charset=utf-8",
    // no-transform: Next's gzip compression (and proxies) would otherwise hold small
    // writes back, so text deltas arrived in one burst at the end (measured in C2).
    "Cache-Control": "no-store, no-transform",
    "X-Accel-Buffering": "no",
    "X-Content-Type-Options": "nosniff",
    ...extra,
  });

  /** A whole turn in quick answers mode, without calling the model. */
  const quickAnswers = (chatRequest: ChatRequest, reason: FallbackReason, headers: ExtraHeaders) => {
    entry.mode = "fallback";
    entry.fallback = reason;
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const emit = (event: ChatEvent) => {
          if (event.type === "text" && entry.ttftMs === null) entry.ttftMs = Date.now() - startedAt;
          try {
            controller.enqueue(encoder.encode(encodeEvent(event)));
          } catch {
            // The visitor has gone.
          }
        };
        try {
          await emitFallback(fallbackTurn(chatRequest), emit, request.signal);
        } catch (error) {
          // A bug in the scripted answers must still end the turn.
          console.error(`[chat] quick answers failed: ${describeError(error)}`);
          entry.errorClass = "fallback";
          emit({ type: "error", message: config.bot.messages.error, retryable: true });
        } finally {
          entry.totalMs = Date.now() - startedAt;
          settle();
          try {
            controller.close();
          } catch {
            // Already closed by a cancel.
          }
        }
      },
    });
    return new Response(stream, { headers: streamHeaders(headers) });
  };

  // 2. The secret and the session cookie. Production without the secret can't count anything.
  const secret = sessionSecret();
  const session = secret ? resolveSession(request.headers, secret) : null;
  const cookie: ExtraHeaders = session?.setCookie ? { "Set-Cookie": session.setCookie } : {};
  if (secret && session) {
    entry.ip = hashId(clientIp(request.headers), secret);
    entry.session = hashId(session.id, secret);
  }

  // 3. Parse and validate.
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return refuse(json(400, { error: "invalid" }, cookie), { errorClass: "invalid" });
  }
  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) return refuse(json(400, { error: "invalid" }, cookie), { errorClass: "invalid" });
  const chatRequest = parsed.data;

  // Development only: show a widget state without real failures or API cost (C3, C6).
  let simulation: Simulation | null = null;
  if (process.env.NODE_ENV === "development") {
    simulation = parseSimulation(request.headers.get("x-chat-simulate"));
    if (simulation && !ROUTE_SIMULATIONS.has(simulation)) {
      settle();
      return simulate(simulation, request.signal);
    }
  }

  const failure = checkRequest(chatRequest, config.chat);
  if (failure) {
    const errorBody = failure.body;
    return refuse(json(failure.status, errorBody, cookie, failure.retryAfter), {
      ...(failure.status === 429 ? { limit: "session" as const } : { errorClass: "error" in errorBody ? errorBody.error : "invalid" }),
    });
  }

  // Without the secret nothing can be counted, so no model call (Tech.md 7.9).
  if (!secret) {
    entry.limit = "unavailable";
    return quickAnswers(chatRequest, "secret", cookie);
  }

  // 4 to 8. Burst, IP day, session cap, global day, spend guard; and the "AI unavailable" flag, in parallel.
  const evalBypass = isEvalRequest(request);
  if (evalBypass) entry.eval = true;
  const store = requestStore();
  const keys = limitKeys(getBusinessId());
  const now = new Date();
  const [outcome, flagTtl] = await Promise.all([
    runChecks({
      store,
      keys,
      ip: entry.ip!,
      session: entry.session!,
      limits: { ...config.chat.limits, maxUserMessagesPerSession: config.chat.maxUserMessagesPerSession },
      budget: config.chat.budget,
      now,
      evalBypass,
    }),
    store.ttl(keys.aiUnavailable()),
  ]);
  entry.store = store.label();

  if (outcome.kind === "reject") {
    return refuse(json(outcome.status, outcome.body, cookie, outcome.retryAfter), { limit: outcome.limit });
  }
  if (outcome.kind === "budget") {
    entry.limit = outcome.limit;
    return quickAnswers(chatRequest, outcome.limit, cookie);
  }

  // The global day count is for model turns only (C5); a quick answers turn gives it back.
  const globalKey = keys.globalDay(now);
  const giveBackGlobal = async (s: RequestStore) => {
    if (!outcome.counted.includes(globalKey)) return;
    try {
      await s.decrement(globalKey);
    } catch (error) {
      console.warn(`[chat] global count not given back: ${describeError(error)}`);
    }
  };

  const noModel: FallbackReason | null = !process.env.ANTHROPIC_API_KEY
    ? "no_key"
    : simulation === "fallback"
      ? "simulated"
      : flagTtl > 0
        ? "flag"
        : null;
  if (noModel) {
    entry.limit = noModel === "no_key" ? "budget" : null;
    await giveBackGlobal(store);
    return quickAnswers(chatRequest, noModel, cookie);
  }

  // 9. Stream the turn. Every turn ends with exactly one done, error or limit.
  const abort = new AbortController();
  request.signal.addEventListener("abort", () => abort.abort(), { once: true });

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      let firstTextAt: number | null = null;
      /** Anything after `mode` reached the visitor (text, cards, a cart change, a lead card). */
      let contentSent = false;
      let summary: TurnSummary | undefined;
      let failed = false;

      const emit = (event: ChatEvent) => {
        if (!open) return;
        if (event.type === "text" && firstTextAt === null) firstTextAt = Date.now();
        if (event.type !== "mode") contentSent = true;
        try {
          controller.enqueue(encoder.encode(encodeEvent(event)));
        } catch {
          open = false; // The visitor has gone; nothing more to send.
        }
      };

      entry.mode = "ai";
      emit({ type: "mode", value: "ai" });

      try {
        summary = await runTurn({
          messages: chatRequest.messages,
          context: chatRequest.context,
          emit,
          signal: abort.signal,
          onSummary: (value) => (summary = value),
          ...(simulation ? { model: failingModel(simulation) } : {}),
        });
        emit({ type: "done", ...(isDev ? { usage: summary.usage } : {}) });
      } catch (error) {
        const kind = classifyError(error);
        if (kind === "unavailable" && !contentSent) {
          // Auth, permission, billing or the Console spend cap: quick answers for this turn,
          // and the flag keeps the next 10 minutes off the API (Tech.md 7.9).
          entry.mode = "fallback";
          entry.fallback = "api";
          entry.limit = "budget";
          entry.errorClass = errorClassName(error);
          console.warn(`[chat] AI unavailable, quick answers for ${unavailableTtl()} s: ${describeError(error)}`);
          try {
            await store.increment(keys.aiUnavailable(), unavailableTtl());
          } catch (flagError) {
            console.warn(`[chat] AI unavailable flag not set: ${describeError(flagError)}`);
          }
          await giveBackGlobal(store);
          try {
            await emitFallback(fallbackTurn(chatRequest), emit, abort.signal);
          } catch (fallbackError) {
            console.error(`[chat] quick answers failed: ${describeError(fallbackError)}`);
            emit({ type: "error", message: config.bot.messages.error, retryable: true });
          }
        } else {
          const event = errorToEvent(error, { error: config.bot.messages.error });
          failed = true;
          entry.errorClass = event ? errorClassName(error) : "aborted";
          if (event?.type === "error" && !event.retryable) console.error(`[chat] ${describeError(error)}`);
          else if (event && isDev) console.warn(`[chat] ${describeError(error)}`);
          // Aborted: the visitor closed the chat or the script was stopped. Still end the turn.
          emit(event ?? { type: "error", message: config.bot.messages.error, retryable: true });
        }
      } finally {
        // A turn that failed before any text gives its counts back, so Retry is fair (owner, C5 Q8).
        if (failed && !summary?.textSent && outcome.counted.length) {
          try {
            await Promise.all(outcome.counted.map((key) => store.decrement(key)));
          } catch (error) {
            console.warn(`[chat] counts not given back: ${describeError(error)}`);
          }
        }

        const usage = summary?.usage;
        if (usage) {
          entry.iterations = summary!.calls;
          entry.tools = summary!.tools;
          entry.stopReason = summary!.stopReason;
          entry.usage = {
            input: usage.inputTokens,
            output: usage.outputTokens,
            cacheRead: usage.cacheReadTokens,
            cacheWrite: usage.cacheWriteTokens,
          };
          entry.costUsd = usage.costUsd;
          // The spend guard counts every model call, eval requests included (Tech.md 8.1).
          spend = () => recordSpend(store, keys, usage.costUsd, now);
        }
        entry.ttftMs = firstTextAt === null ? null : firstTextAt - startedAt;
        entry.totalMs = Date.now() - startedAt;
        entry.store = store.label();
        settle();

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

  return new Response(stream, { headers: streamHeaders(cookie) });
}

/** The error's class name for the log ("APIConnectionError"), never its message. */
function errorClassName(error: unknown): string {
  if (error instanceof Error) return error.constructor?.name || error.name || "Error";
  return typeof error;
}
