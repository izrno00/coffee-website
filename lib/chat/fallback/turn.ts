import "server-only";

import { getConfig } from "@/lib/business/config";
import { brewMethodLabel, formatDayRange, formatList, formatPrice } from "@/lib/business/format";
import { getProduct } from "@/lib/business/products";
import type { BrewMethod, Product } from "@/lib/business/schema";
import { formatCents } from "@/lib/pricing";
import { cartSubtotalCents, resolveContext, type VisitorContext } from "../context";
import type { ChatEvent, ChatRequest, LeadDraft } from "../protocol";
import { shippingFacts } from "../shipping";
import { toProductCard } from "../tools";
import { answerOf, entryWithKeyword, faqIndex, matchFaq, rankFaq, relatedQuestions, type FaqIndex } from "./faq";
import { intent, type Intent, type ProductTopic } from "./intent";
import { hashText, looksNonEnglish, plain } from "./normalize";

/**
 * `fallbackTurn()` (C6): one visitor message -> the scripted reply as the
 * same events an AI turn sends (Tech.md 7.3): `mode: "fallback"` first, the
 * text in 3 or 4 chunks, product cards or an empty lead form, follow-up
 * suggestions, then `done`. English only (PRD 4.7).
 */

export type FallbackInput = {
  messages: ChatRequest["messages"];
  context: ChatRequest["context"];
  index?: FaqIndex;
};

type Reply = {
  text: string;
  slugs?: string[];
  lead?: { type: string; message: string };
  suggestions: string[];
};

const MAX_SUGGESTIONS = 3;

/** A `match:` keyword of each method's brewing entry in quick-answers.md. */
const METHOD_KEYWORD: Record<BrewMethod, string> = {
  "pour-over": "v60",
  aeropress: "aeropress",
  "french-press": "french press",
  "moka-pot": "moka pot",
  espresso: "espresso recipe",
  "cold-brew": "cold brew",
};

/** "{name} is {price}" with values; unknown placeholders stay as they are. */
function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

/** Labels read inside a sentence: "French press, pour-over and moka pot". */
function methodList(product: Product): string {
  const labels = product.brewMethods.map((method) => {
    const label = brewMethodLabel(method);
    return /^(AeroPress|French)/.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1);
  });
  return formatList(labels);
}

const lowerList = (items: string[]) => formatList(items.map((item) => item.charAt(0).toLowerCase() + item.slice(1)));

function productLine(product: Product, topic: ProductTopic): string {
  const copy = getConfig().bot.fallback.product;
  const values = {
    name: product.name,
    withMilk: product.details.withMilk,
    methods: methodList(product),
    notes: lowerList(product.notes),
    summary: product.summary,
    price: formatPrice(product.price),
    size: product.sizeGrams,
    caffeine: product.caffeine,
    intensity: product.intensity,
    region: product.region,
    origin: product.origin,
    story: product.details.story,
    suits: product.details.suits,
  };
  return fill(copy[topic], values);
}

/** Starter questions, other than the one just asked. */
function starters(text: string): string[] {
  const asked = plain(text);
  return getConfig().bot.starters.filter((starter) => plain(starter) !== asked);
}

/**
 * Up to three suggestions: `first`, then related FAQ questions, then the
 * starters. No repeats (a starter that reaches the same FAQ entry as another
 * chip counts as a repeat), never the message itself.
 */
function pickSuggestions(text: string, first: string[], related: string[], index: FaqIndex = faqIndex()): string[] {
  const keyOf = (item: string) => matchFaq(item, index)?.entry.question ?? plain(item);
  const asked = keyOf(text);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of [...first, ...related, ...starters(text)]) {
    const key = keyOf(item);
    if (!plain(item) || key === asked || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length === MAX_SUGGESTIONS) break;
  }
  return out;
}

/** Related FAQ questions for a free-form message. */
function relatedToText(text: string, exclude: string[], index: FaqIndex): string[] {
  return rankFaq(text, index)
    .map((match) => match.entry.question)
    .filter((question) => !exclude.includes(question))
    .slice(0, MAX_SUGGESTIONS);
}

function buildReply(found: Intent, text: string, visitor: VisitorContext, index: FaqIndex): Reply {
  const { bot, business } = getConfig();
  const copy = bot.fallback;
  const responseTime = business.contact.responseTime;

  switch (found.kind) {
    case "lead": {
      const lead = { type: found.leadType, message: found.message };
      const answer = found.entry
        ? `${answerOf(found.entry)} ${fill(copy.leadAfterAnswer, { responseTime })}`
        : fill(copy.lead, { responseTime });
      return { text: answer, lead, suggestions: [] };
    }

    case "health":
    case "faq": {
      const { entry } = found;
      return {
        text: answerOf(entry),
        slugs: entry.cards,
        suggestions: pickSuggestions(text, entry.offerTeam ? [copy.teamChip] : [], relatedQuestions(entry, MAX_SUGGESTIONS, index)),
      };
    }

    case "shipping": {
      const facts = shippingFacts(found.country, visitor.cart);
      const related = relatedToText("how long does delivery take customs", [], index);
      if (!facts.shipsThere) {
        return {
          text: fill(copy.shipping.notShipped, { country: facts.countryName }),
          suggestions: pickSuggestions(text, [], related),
        };
      }
      const parts = [
        fill(copy.shipping.ships, {
          country: facts.countryName,
          standardPrice: formatPrice(facts.standard.price),
          standardDays: formatDayRange(facts.standard.days),
          expressPrice: formatPrice(facts.express.price),
          expressDays: formatDayRange(facts.express.days),
          threshold: formatPrice(facts.threshold),
        }),
      ];
      if (facts.subtotalCents > 0) {
        parts.push(
          facts.freeStandard
            ? copy.shipping.cartFree
            : fill(copy.shipping.cartAway, { missing: formatCents(facts.missingCents) }),
        );
      }
      if (facts.region !== "US") parts.push(copy.shipping.duties);
      return { text: parts.join(" "), suggestions: pickSuggestions(text, [], related) };
    }

    case "cart": {
      const subtotal = cartSubtotalCents(visitor.cart);
      // Free standard shipping has one threshold in every region.
      const facts = shippingFacts("US", visitor.cart);
      const threshold = formatPrice(facts.threshold);
      const reply =
        subtotal === 0
          ? fill(copy.cart.empty, { threshold })
          : facts.freeStandard
            ? fill(copy.cart.free, { subtotal: formatCents(subtotal) })
            : fill(copy.cart.away, { subtotal: formatCents(subtotal), missing: formatCents(facts.missingCents) });
      return { text: reply, suggestions: pickSuggestions(text, [], relatedToText("shipping cost free shipping delivery time", [], index)) };
    }

    case "add_to_cart":
      return {
        text: found.slugs.length > 0 ? copy.addToCart.withCards : copy.addToCart.noProduct,
        slugs: found.slugs,
        suggestions: pickSuggestions(text, [], relatedToText("free shipping", [], index)),
      };

    case "product": {
      const products = found.slugs.map((slug) => getProduct(slug)).filter((product): product is Product => Boolean(product));
      const lines =
        products.length === 1
          ? [productLine(products[0], found.topic)]
          : products.map((product) => fill(copy.recommend.line, { name: product.name, summary: product.summary }));
      return {
        text: lines.join("\n\n"),
        // No card for the coffee whose page the visitor is already on.
        slugs: found.onItsPage ? [] : products.map((product) => product.slug),
        suggestions: pickSuggestions(text, [], relatedToText(text, [], index)),
      };
    }

    case "recommend": {
      const products = found.slugs.map((slug) => getProduct(slug)!);
      const intro = products.length === 1 ? copy.recommend.one : copy.recommend.two;
      const lines = products.map((product) => fill(copy.recommend.line, { name: product.name, summary: product.summary }));
      // What people ask next: how to brew the first coffee, shipping, and the decaf (or milk) question.
      const next = [
        entryWithKeyword(METHOD_KEYWORD[products[0].brewMethods[0]], index)?.question,
        entryWithKeyword("shipping cost", index)?.question,
        entryWithKeyword(found.slugs.includes("decaf-swiss-water") ? "latte" : "decaf", index)?.question,
      ].filter((question): question is string => Boolean(question));
      return { text: [intro, ...lines].join("\n\n"), slugs: found.slugs, suggestions: pickSuggestions(text, next, [], index) };
    }

    case "small_talk": {
      const variants = copy.smallTalk[found.type];
      return { text: variants[hashText(text) % variants.length], suggestions: pickSuggestions(text, [], []) };
    }

    case "unknown":
      return { text: copy.unknown, suggestions: pickSuggestions(text, [copy.teamChip], []) };
  }
}

/** Splits text into 3 or 4 chunks at spaces, so it arrives like a streamed reply. */
export function chunkText(text: string, parts = text.length > 160 ? 4 : 3): string[] {
  const words = text.match(/\S+\s*/g) ?? [];
  if (words.length <= parts) return words.length ? words : [text];
  const size = Math.ceil(words.length / parts);
  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += size) chunks.push(words.slice(i, i + size).join(""));
  return chunks;
}

/** Whether Mila already said the intro in this chat (Start over clears the history, so it comes back). */
function introShown(messages: ChatRequest["messages"], intro: string): boolean {
  return messages.some((message) => message.role === "assistant" && message.text.includes(intro));
}

export function fallbackTurn(input: FallbackInput): ChatEvent[] {
  const { bot, leads } = getConfig();
  const copy = bot.fallback;
  const index = input.index ?? faqIndex();
  const visitor = resolveContext(input.context);

  const userMessages = input.messages.filter((message) => message.role === "user");
  const text = userMessages.at(-1)?.text ?? "";
  const previousUserText = userMessages.at(-2)?.text ?? null;

  const found = intent(text, { productSlug: visitor.productSlug, previousUserText, index });
  const reply = buildReply(found, text, visitor, index);

  const nonEnglish = looksNonEnglish(text);
  const lead: string[] = [];
  if (!introShown(input.messages, copy.intro)) {
    lead.push(nonEnglish ? `${copy.intro} ${copy.englishOnly}` : copy.intro);
  } else if (nonEnglish && found.kind === "unknown") {
    lead.push(copy.englishOnly);
  }
  const fullText = [...lead, reply.text].join("\n\n");

  const events: ChatEvent[] = [{ type: "mode", value: "fallback" }];
  for (const delta of chunkText(fullText)) events.push({ type: "text", delta });
  if (reply.slugs?.length) events.push({ type: "products", items: reply.slugs.slice(0, 3).map(toProductCard) });
  if (reply.lead) {
    const type = leads.types.find((item) => item.id === reply.lead!.type) ?? leads.types.at(-1)!;
    const draft: LeadDraft = {
      type: type.id,
      typeLabel: type.label,
      name: "",
      email: "",
      company: null,
      message: reply.lead.message.slice(0, 2000),
      // No AI summary in quick answers mode; the card hides an empty summary.
      summary: "",
    };
    events.push({ type: "lead_draft", lead: draft, mode: "form" });
  }
  if (reply.suggestions.length >= 2) events.push({ type: "suggestions", items: reply.suggestions });
  events.push({ type: "done" });
  return events;
}

/** Total pause between text chunks stays under 300 ms (C6 brief). */
const CHUNK_DELAY_MS = 70;

/**
 * Sends the events with tiny pauses between text chunks, so the reply feels
 * like the AI. Stops early when `signal` aborts (the visitor left).
 */
export async function emitFallback(events: ChatEvent[], emit: (event: ChatEvent) => void, signal?: AbortSignal): Promise<void> {
  let textSeen = false;
  for (const event of events) {
    if (signal?.aborted) return;
    if (event.type === "text") {
      if (textSeen) await new Promise((resolve) => setTimeout(resolve, CHUNK_DELAY_MS));
      textSeen = true;
    }
    emit(event);
  }
}
