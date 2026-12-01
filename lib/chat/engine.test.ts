import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { runTurn, type ModelStream, type StreamModel } from "./engine";
import type { ChatEvent } from "./protocol";

type Block =
  | { type: "text"; text: string; chunks?: string[] }
  | { type: "thinking" }
  | { type: "tool_use"; id: string; name: string; input: unknown };

type Scripted = { blocks: Block[]; stop: Anthropic.Beta.BetaMessage["stop_reason"] };

/** A fake model that plays the scripted responses in order and records each request. */
function fakeModel(script: Scripted[]) {
  const requests: Parameters<StreamModel>[0][] = [];
  const model: StreamModel = (params) => {
    // Copy the messages: the engine keeps appending to the same array.
    requests.push({ ...params, messages: structuredClone(params.messages) });
    const step = script[requests.length - 1];
    if (!step) throw new Error("No more scripted responses");

    const content = step.blocks.map((block) =>
      block.type === "text"
        ? { type: "text", text: block.text, citations: null }
        : block.type === "thinking"
          ? { type: "thinking", thinking: "", signature: "sig" }
          : { type: "tool_use", id: block.id, name: block.name, input: block.input },
    ) as Anthropic.Beta.BetaContentBlock[];

    async function* events() {
      for (const [index, block] of step.blocks.entries()) {
        yield { type: "content_block_start", index, content_block: content[index] };
        if (block.type === "text") {
          for (const text of block.chunks ?? [block.text]) {
            yield { type: "content_block_delta", index, delta: { type: "text_delta", text } };
          }
        }
        yield { type: "content_block_stop", index };
      }
    }

    const stream = {
      [Symbol.asyncIterator]: () => events() as AsyncIterator<Anthropic.Beta.Messages.BetaRawMessageStreamEvent>,
      finalMessage: async () =>
        ({
          id: "msg",
          type: "message",
          role: "assistant",
          model: "claude-sonnet-5-5",
          content,
          stop_reason: step.stop,
          stop_sequence: null,
          usage: { input_tokens: 100, output_tokens: 50, cache_read_input_tokens: 13000, cache_creation_input_tokens: 0 },
        }) as unknown as Anthropic.Beta.BetaMessage,
    } satisfies ModelStream;
    return stream;
  };
  return { model, requests };
}

async function turn(script: Scripted[], text = "hi", cart: { slug: string; quantity: number }[] = []) {
  const events: ChatEvent[] = [];
  const { model, requests } = fakeModel(script);
  const summary = await runTurn({
    messages: [{ role: "user", text }],
    context: { path: "/shop/tamale", cart },
    emit: (event) => events.push(event),
    model,
  });
  const text_ = events.filter((event) => event.type === "text").map((event) => event.delta).join("");
  return { events, requests, summary, text: text_ };
}

describe("runTurn", () => {
  it("streams text, strips the follow-ups tag and emits suggestions", async () => {
    const { events, text, requests } = await turn([
      {
        stop: "end_turn",
        blocks: [
          { type: "thinking" },
          { type: "text", text: "", chunks: ["Tamale is bright — ", "and juicy.\n<follow", "ups>Is it good iced? | Grind for V60?</followups>"] },
        ],
      },
    ]);
    expect(text).toBe("Tamale is bright, and juicy.");
    expect(events.at(-1)).toEqual({ type: "suggestions", items: ["Is it good iced?", "Grind for V60?"] });

    // The request: cached system block, tools, history and the context system message last.
    const [request] = requests;
    expect(request.system).toEqual([expect.objectContaining({ type: "text", cache_control: { type: "ephemeral" } })]);
    expect(request.tools?.map((tool) => (tool as { name: string }).name)).toEqual([
      "show_products",
      "add_to_cart",
      "get_shipping_quote",
      "prepare_lead",
    ]);
    expect(request.messages.at(-1)).toEqual({
      role: "system",
      content: "Website context: The visitor is on the product page for Tamale (tamale). Tamale costs $21.00 for a 250 g bag. \"This one\", \"this coffee\" or \"it\" in their message means Tamale, so answer about Tamale directly and don't ask which coffee they mean. Their cart is empty.",
    });
    expect(request).not.toHaveProperty("thinking");
    expect(request).not.toHaveProperty("tool_choice");
    expect(request).not.toHaveProperty("temperature");
    expect(request.fallbacks).toBe("default");
  });

  it("runs tools, sends all results in one message and loops", async () => {
    const { events, requests, summary, text } = await turn(
      [
        {
          stop: "tool_use",
          blocks: [
            { type: "thinking" },
            { type: "tool_use", id: "t1", name: "add_to_cart", input: { items: [{ slug: "tamale", quantity: 2 }] } },
            { type: "tool_use", id: "t2", name: "show_products", input: { slugs: ["nope"] } },
          ],
        },
        { stop: "end_turn", blocks: [{ type: "text", text: "Added 2 bags of Tamale!" }] },
      ],
      "add two Tamale",
    );

    expect(events.find((event) => event.type === "cart_add")).toEqual({
      type: "cart_add",
      items: [{ slug: "tamale", name: "Tamale", quantity: 2, capped: false }],
    });
    expect(text).toBe("Added 2 bags of Tamale!");
    expect(summary.tools).toEqual(["add_to_cart", "show_products"]);
    expect(summary.calls).toBe(2);

    // Second request: the assistant content unchanged (thinking included), then one user message with both results.
    const second = requests[1].messages;
    const assistant = second.at(-2) as Anthropic.Beta.BetaMessageParam;
    expect(assistant.role).toBe("assistant");
    expect((assistant.content as { type: string }[]).map((block) => block.type)).toEqual(["thinking", "tool_use", "tool_use"]);
    const results = second.at(-1) as { role: string; content: Anthropic.Beta.BetaToolResultBlockParam[] };
    expect(results.role).toBe("user");
    expect(results.content.map((block) => [block.tool_use_id, block.is_error ?? false])).toEqual([
      ["t1", false],
      ["t2", true],
    ]);
  });

  it("keeps text from separate blocks apart", async () => {
    const { text } = await turn([
      {
        stop: "tool_use",
        blocks: [
          { type: "text", text: "Let me look." },
          { type: "tool_use", id: "t1", name: "show_products", input: { slugs: ["tamale"] } },
        ],
      },
      { stop: "end_turn", blocks: [{ type: "text", text: "Here you go." }] },
    ]);
    expect(text).toBe("Let me look.\n\nHere you go.");
  });

  it("stops after the maximum number of model calls", async () => {
    const toolStep: Scripted = {
      stop: "tool_use",
      blocks: [{ type: "tool_use", id: "t", name: "show_products", input: { slugs: ["oruro"] } }],
    };
    const { summary, events } = await turn([toolStep, toolStep, toolStep, toolStep]);
    expect(summary.calls).toBe(3);
    expect(events.filter((event) => event.type === "products")).toHaveLength(3);
  });

  it("answers a refusal kindly when nothing was said yet, without suggestions", async () => {
    const { text, events } = await turn([{ stop: "refusal", blocks: [] }]);
    expect(text).toBe("Sorry, I can't help with that one. Is there anything coffee-related I can do for you?");
    expect(events.some((event) => event.type === "suggestions")).toBe(false);
  });

  it("ends normally on max_tokens with the text so far", async () => {
    const { text, summary } = await turn([{ stop: "max_tokens", blocks: [{ type: "text", text: "A long answer" }] }]);
    expect(text).toBe("A long answer");
    expect(summary.stopReason).toBe("max_tokens");
  });

  it("adds up usage and estimates the cost", async () => {
    const { summary } = await turn([{ stop: "end_turn", blocks: [{ type: "text", text: "Hi!" }] }]);
    expect(summary.usage).toMatchObject({ calls: 1, inputTokens: 100, outputTokens: 50, cacheReadTokens: 13000 });
    // 100 × $2 + 50 × $10 + 13,000 × $0.10 per million tokens.
    expect(summary.usage.costUsd).toBeCloseTo(0.002, 6);
  });
});
