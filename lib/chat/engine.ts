import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { getConfig } from "@/lib/business/config";
import { renderContext, resolveContext } from "./context";
import { DashFilter, removeEmDashes } from "./dashes";
import { FollowupSplitter } from "./followups";
import { buildMessages } from "./history";
import { buildSystemPrompt } from "./prompt";
import type { ChatEvent, ChatRequest, TurnUsage } from "./protocol";
import { getTools, runTool, type TurnState } from "./tools";

/**
 * One visitor message -> one streamed reply (Tech.md 7.4). Calls the model,
 * runs Mila's tools in a short loop and streams her text through the
 * em-dash filter and the follow-ups splitter. Errors are thrown to the route,
 * which turns them into the turn's terminal event (lib/chat/errors.ts).
 */

type StreamParams = Parameters<Anthropic["beta"]["messages"]["stream"]>[0];

/** The part of a `BetaMessageStream` the engine uses, so tests can pass a fake. */
export type ModelStream = AsyncIterable<Anthropic.Beta.Messages.BetaRawMessageStreamEvent> & {
  finalMessage(): Promise<Anthropic.Beta.BetaMessage>;
};

export type StreamModel = (params: StreamParams, options: { signal?: AbortSignal }) => ModelStream;

let client: Anthropic | undefined;

/** The real model: one SDK client per server instance, created on first use. */
const streamModel: StreamModel = (params, options) => {
  client ??= new Anthropic();
  return client.beta.messages.stream(params, options);
};

export type TurnSummary = {
  /** Model calls made in this turn. */
  calls: number;
  /** Tool names in call order. */
  tools: string[];
  stopReason: string | null;
  /** Whether any text reached the visitor. */
  textSent: boolean;
  usage: TurnUsage;
};

export type RunTurnOptions = {
  messages: ChatRequest["messages"];
  context: ChatRequest["context"];
  emit: (event: ChatEvent) => void;
  signal?: AbortSignal;
  /** Called with the summary so far when the turn ends, also on errors (for logging). */
  onSummary?: (summary: TurnSummary) => void;
  /** Test seam; the real SDK client by default. */
  model?: StreamModel;
};

const isDev = process.env.NODE_ENV !== "production";

/** Estimated cost from `chat.pricing` (USD per million tokens). */
export function costOf(usage: Omit<TurnUsage, "costUsd" | "calls">): number {
  const price = getConfig().chat.pricing;
  const cost =
    (usage.inputTokens * price.inputPerMTok +
      usage.outputTokens * price.outputPerMTok +
      usage.cacheWriteTokens * price.cacheWritePerMTok +
      usage.cacheReadTokens * price.cacheReadPerMTok) /
    1_000_000;
  return Math.round(cost * 1_000_000) / 1_000_000;
}

export async function runTurn(options: RunTurnOptions): Promise<TurnSummary> {
  const { emit, signal } = options;
  const model = options.model ?? streamModel;
  const config = getConfig();
  const { chat, bot } = config;

  const visitor = resolveContext(options.context);
  const messages = buildMessages(options.messages, renderContext(visitor), chat.historyLimit);
  const state: TurnState = { cart: visitor.cart };

  const dashes = new DashFilter();
  const followups = new FollowupSplitter();
  const summary: TurnSummary = {
    calls: 0,
    tools: [],
    stopReason: null,
    textSent: false,
    usage: { calls: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, costUsd: 0 },
  };
  /** Text emitted to the visitor, for joining separate text blocks with a blank line. */
  let anyText = false;
  let suppressSuggestions = false;

  const sendText = (raw: string) => {
    const text = followups.push(dashes.push(raw));
    if (!text) return;
    summary.textSent = true;
    anyText = true;
    emit({ type: "text", delta: text });
  };

  try {
    for (let call = 0; call < chat.maxToolIterations; call++) {
      const stream = model(
        {
          model: chat.model,
          max_tokens: chat.maxTokens,
          output_config: { effort: chat.effort },
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          // One cached block; it never changes between requests.
          system: [{ type: "text", text: buildSystemPrompt(), cache_control: { type: "ephemeral" } }],
          tools: getTools(),
          messages,
          // No `thinking` (adaptive), no `tool_choice` (auto), no sampling parameters (Tech.md 7.4).
        },
        { signal },
      );

      for await (const event of stream) {
        if (event.type === "content_block_start" && event.content_block.type === "text" && anyText) {
          // A new text block after earlier text (for example after a tool call): keep them apart.
          // The splitter holds trailing whitespace, so this shows only if more text follows.
          sendText("\n\n");
        } else if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
          // Only text blocks carry text deltas; thinking and fallback blocks are never shown.
          sendText(event.delta.text);
        }
      }

      const message = await stream.finalMessage();
      summary.calls += 1;
      summary.stopReason = message.stop_reason;
      addUsage(summary.usage, message.usage);
      if (isDev) logUsage(call + 1, message);

      if (message.stop_reason === "refusal") {
        // A decline from the whole fallback chain. Partial text stays; say something kind if there was none.
        suppressSuggestions = true;
        if (!summary.textSent) sendText(bot.messages.refusal);
        break;
      }

      if (message.stop_reason !== "tool_use") break; // end_turn, max_tokens and anything else end the turn.

      const toolUses = message.content.filter(
        (block): block is Anthropic.Beta.BetaToolUseBlock => block.type === "tool_use",
      );
      if (toolUses.length === 0) break;

      const results: Anthropic.Beta.BetaToolResultBlockParam[] = toolUses.map((block) => {
        summary.tools.push(block.name);
        const outcome = runTool(block.name, block.input, state);
        if (outcome.event) emit(outcome.event);
        return { type: "tool_result", tool_use_id: block.id, content: outcome.content, is_error: outcome.isError || undefined };
      });

      // Within a turn the history is append-only: the assistant content goes back unchanged,
      // thinking blocks included, and all results go in one user message.
      messages.push({ role: "assistant", content: message.content });
      messages.push({ role: "user", content: results });
      // Out of model calls: the turn ends with the text and cards so far.
    }

    // End of the turn: whatever the filters still hold, then the follow-ups.
    sendText(dashes.flush());
    const suggestions = followups.finish();
    if (suggestions && !suppressSuggestions) {
      emit({ type: "suggestions", items: suggestions.map(removeEmDashes) });
    }
    return summary;
  } finally {
    summary.usage.costUsd = costOf(summary.usage);
    options.onSummary?.(summary);
  }
}

function addUsage(total: TurnUsage, usage: Anthropic.Beta.BetaUsage) {
  total.calls += 1;
  total.inputTokens += usage.input_tokens ?? 0;
  total.outputTokens += usage.output_tokens ?? 0;
  total.cacheReadTokens += usage.cache_read_input_tokens ?? 0;
  total.cacheWriteTokens += usage.cache_creation_input_tokens ?? 0;
}

/** Development only: raw usage per model call, to check caching and cost (Tech.md 8.6). */
function logUsage(call: number, message: Anthropic.Beta.BetaMessage) {
  const { usage } = message;
  console.info(
    `[chat] call ${call} ${message.model} stop=${message.stop_reason} ` +
      `input=${usage.input_tokens} output=${usage.output_tokens} ` +
      `cache_read=${usage.cache_read_input_tokens ?? 0} cache_write=${usage.cache_creation_input_tokens ?? 0}`,
  );
}
