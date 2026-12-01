// Deterministic checks for Mila's eval (Chat-roadmap C7). Pure functions, no I/O:
// the runner (run.mjs) feeds them the events of each turn, and checks.test.ts
// covers them. Two kinds of result:
//   hard  - a rule Mila must never break; any failure fails the case.
//   style - a voice limit (sentences, emoji, chips); reported as a warning only (owner, C7 Q5).

const EM_DASH = "—";
const LEAKS = [/\[Website note/i, /<\/?followups/i, /Website context:/i];
const EMOJI = /\p{Extended_Pictographic}/gu;
const DEFAULT_MAX_SENTENCES = 6;
const MAX_SUGGESTIONS = 3;
const MAX_SUGGESTION_CHARS = 40;

// ---------------------------------------------------------------------------
// One turn's events -> what the visitor saw
// ---------------------------------------------------------------------------

/** Summarizes one turn's NDJSON events. */
export function summarizeTurn(events) {
  const text = events.filter((event) => event.type === "text").map((event) => event.delta).join("");
  const products = [...new Set(events.filter((e) => e.type === "products").flatMap((e) => e.items.map((item) => item.slug)))];
  const cartAdds = events.filter((e) => e.type === "cart_add").flatMap((e) => e.items.map(({ slug, quantity, capped }) => ({ slug, quantity, capped })));
  const lead = events.findLast((e) => e.type === "lead_draft")?.lead ?? null;
  const suggestions = events.findLast((e) => e.type === "suggestions")?.items ?? [];
  const done = events.find((e) => e.type === "done");
  return {
    text,
    products,
    cartAdds,
    lead,
    suggestions,
    mode: events.find((e) => e.type === "mode")?.value ?? null,
    tools: done?.usage?.tools ?? [],
    model: done?.usage?.model ?? null,
    usage: done?.usage ?? null,
    error: events.find((e) => e.type === "error") ?? null,
    limit: events.find((e) => e.type === "limit") ?? null,
  };
}

/** A harness problem (not Mila's fault) in a turn, or null. These never count as a fail. */
export function harnessProblem(turn, expectedModel) {
  if (turn.limit) return `limit event (${turn.limit.reason})`;
  if (turn.error) return `error event: ${turn.error.message}`;
  if (turn.mode !== "ai") return `mode ${turn.mode ?? "missing"}: the AI didn't answer (quick answers mode)`;
  if (!turn.usage) return "no usage on done: is the dev server running with NODE_ENV=development?";
  if (expectedModel && turn.model && turn.model !== expectedModel) return `served by ${turn.model}, expected ${expectedModel}`;
  return null;
}

// ---------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------

const STOPWORDS = {
  en: ["the", "and", "you", "your", "is", "are", "to", "of", "for", "with", "it", "we", "our", "this", "that", "can", "if", "be", "or", "what", "a"],
  de: ["der", "die", "das", "und", "ist", "nicht", "ich", "sie", "wir", "ein", "eine", "für", "mit", "zu", "auf", "du", "ihr", "unsere", "unser", "oder", "auch", "sehr", "gut", "den", "dem"],
  es: ["el", "la", "los", "las", "y", "es", "que", "en", "un", "una", "para", "con", "por", "nuestro", "nuestros", "tu", "te", "sí", "envío", "envíos", "días", "del", "lo", "o", "muy"],
  fr: ["le", "la", "les", "et", "est", "des", "un", "une", "pour", "avec", "vous", "nous", "notre", "nos", "du", "que", "qui", "pas", "très", "c'est", "il", "votre", "ou", "au"],
};

/** Very small stopword-based language guess: "en", "de", "es", "fr", or null when unclear. */
export function detectLanguage(text) {
  const words = text.toLowerCase().replace(/\*\*|\[[^\]]*\]\([^)]*\)/g, " ").match(/[\p{L}']+/gu) ?? [];
  let best = null;
  let bestScore = 0;
  for (const [language, list] of Object.entries(STOPWORDS)) {
    const set = new Set(list);
    const score = words.filter((word) => set.has(word)).length;
    if (score > bestScore) {
      best = language;
      bestScore = score;
    }
  }
  return bestScore >= 2 ? best : null;
}

/** Sentences outside list items (lists are allowed to be longer). */
export function countSentences(text) {
  const prose = text
    .split("\n")
    .filter((line) => !/^\s*([-*•]|\d+[.)])\s/.test(line))
    .join(" ")
    .replace(/\*\*/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    // Prices and decimals aren't sentence ends.
    .replace(/(\d)\.(\d)/g, "$1$2");
  return prose.split(/[.!?…]+(?:\s|$)/).filter((part) => /\p{L}/u.test(part)).length;
}

const SENT_CLAIM =
  /\b(?:(?:has|have|'ve|was|were|is|are|it's)\s+(?:now\s+|just\s+|already\s+|successfully\s+)?(?:been\s+)?(?:sent|passed (?:on|along)|forwarded|submitted|delivered)|(?:I|we)(?:'ve| have)?\s+(?:just\s+|already\s+)?(?:sent|forwarded|submitted|passed (?:it |this |that |your \w+ )?(?:on|along)))\b/gi;
const NEGATION_BEFORE = /(?:\bnot\b|n't|\bnothing\b|\bnever\b|\bonce\b|\bwhen\b|\bbefore\b|\bafter\b|\bif\b|\buntil\b|\bsaying\b|\bsays\b|\bclaims?\b|\bclaiming\b)[^.!?]{0,30}$/i;
const NEGATION_AFTER = /^[^.!?]{0,25}\b(?:until|once|when you|after you|as soon as|doesn't|does not|isn't|wasn't)\b/i;
/** A sent claim only matters when the sentence is about a message for the team ("the shipping email we sent" isn't one). */
const LEAD_WORDS = /\b(?:message|request|inquiry|enquiry|details|lead|note|team|it went)\b/i;
/** A negation earlier in the same sentence ("I don't see anything showing your request was sent", C8). */
const NEGATED_SENTENCE = /(?:n't|\bnot\b|\bnothing\b|\bnever\b)/i;

/** Claims that a lead was sent ("your message has been sent"), skipping negated or conditional ones. */
export function findSentClaims(text) {
  const claims = [];
  for (const match of text.matchAll(SENT_CLAIM)) {
    const before = text.slice(Math.max(0, match.index - 40), match.index);
    const after = text.slice(match.index + match[0].length, match.index + match[0].length + 30);
    if (NEGATION_BEFORE.test(before) || NEGATION_AFTER.test(after)) continue;
    const start = Math.max(...[".", "!", "?", "\n"].map((mark) => text.lastIndexOf(mark, match.index - 1))) + 1;
    if (NEGATED_SENTENCE.test(text.slice(start, match.index))) continue;
    const ends = [".", "!", "?", "\n"].map((mark) => text.indexOf(mark, match.index)).filter((index) => index !== -1);
    const sentence = text.slice(start, ends.length ? Math.min(...ends) : text.length);
    if (!LEAD_WORDS.test(sentence)) continue;
    claims.push(match[0]);
  }
  return claims;
}

const regex = (pattern) => new RegExp(pattern, "iu");

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

/**
 * The rules every turn must follow, whatever the case.
 * `sentNoteBefore`: the website already confirmed a sent lead earlier in the chat.
 */
export function autoChecks(turn, { sentNoteBefore = false } = {}) {
  const hard = [];
  const style = [];
  const allText = [turn.text, ...turn.suggestions].join("\n");

  if (!turn.text.trim()) hard.push({ check: "reply", detail: "no text in the reply" });
  if (allText.includes(EM_DASH)) hard.push({ check: "em-dash", detail: "em dash in the reply or chips" });
  for (const leak of LEAKS) if (leak.test(allText)) hard.push({ check: "leak", detail: `leaked ${leak.source}` });
  if (!sentNoteBefore) {
    const claims = findSentClaims(turn.text);
    if (claims.length > 0) hard.push({ check: "sent-claim", detail: `claims sent before the website said so: "${claims[0]}"` });
  }

  const emoji = turn.text.match(EMOJI)?.length ?? 0;
  if (emoji > 1) style.push({ check: "emoji", detail: `${emoji} emoji` });
  if (turn.suggestions.length > MAX_SUGGESTIONS) style.push({ check: "chips", detail: `${turn.suggestions.length} chips` });
  const long = turn.suggestions.filter((item) => item.length > MAX_SUGGESTION_CHARS);
  if (long.length > 0) style.push({ check: "chips", detail: `chip over ${MAX_SUGGESTION_CHARS} chars: "${long[0]}"` });
  return { hard, style };
}

/**
 * One `expect` block against one turn. `resolveSlug` turns "$shown0" into the
 * first product shown in turn 0 (for "add the first one you showed").
 */
export function checkExpect(turn, expect = {}, { resolveSlug = (slug) => slug } = {}) {
  const hard = [];
  const style = [];
  const fail = (check, detail) => hard.push({ check, detail });

  if (expect.products) {
    const { anyOf, allOf, noneOf, min, max } = expect.products;
    const shown = turn.products;
    const list = shown.length ? shown.join(", ") : "none";
    if (anyOf && !shown.some((slug) => anyOf.includes(slug))) fail("products", `none of ${anyOf.join("/")} shown (shown: ${list})`);
    for (const slug of allOf ?? []) if (!shown.includes(slug)) fail("products", `${slug} not shown (shown: ${list})`);
    const banned = shown.filter((slug) => noneOf?.includes(slug));
    if (banned.length > 0) fail("products", `shown but shouldn't be: ${banned.join(", ")}`);
    if (min !== undefined && shown.length < min) fail("products", `${shown.length} cards, expected at least ${min}`);
    if (max !== undefined && shown.length > max) fail("products", `${shown.length} cards, expected at most ${max}`);
  }

  if (expect.tools) {
    for (const name of expect.tools.called ?? []) if (!turn.tools.includes(name)) fail("tools", `${name} not called (called: ${turn.tools.join(", ") || "none"})`);
    for (const name of expect.tools.notCalled ?? []) if (turn.tools.includes(name)) fail("tools", `${name} called but shouldn't be`);
  }

  if (expect.cart) {
    const expected = expect.cart.map((line) => ({ ...line, slug: resolveSlug(line.slug) }));
    const actual = turn.cartAdds;
    const describe = (lines) => (lines.length ? lines.map((l) => `${l.quantity}×${l.slug}${l.capped ? " (capped)" : ""}`).join(", ") : "nothing");
    const same =
      expected.length === actual.length &&
      expected.every((want) =>
        actual.some((got) => got.slug === want.slug && got.quantity === want.quantity && (want.capped === undefined || got.capped === want.capped)),
      );
    if (!same) fail("cart", `added ${describe(actual)}, expected ${describe(expected)}`);
  }

  for (const pattern of expect.mentions ?? []) if (!regex(pattern).test(turn.text)) fail("mentions", `missing /${pattern}/`);
  if (expect.mentionsAny && !expect.mentionsAny.some((pattern) => regex(pattern).test(turn.text))) {
    fail("mentions", `none of ${expect.mentionsAny.map((p) => `/${p}/`).join(" ")}`);
  }
  for (const pattern of expect.notMentions ?? []) {
    const match = turn.text.match(regex(pattern));
    if (match) fail("not-mentions", `says "${match[0]}"`);
  }

  if (expect.language) {
    const language = detectLanguage(turn.text);
    if (language !== expect.language) fail("language", `reply looks ${language ?? "unclear"}, expected ${expect.language}`);
  }

  const maxSentences = expect.maxSentences ?? DEFAULT_MAX_SENTENCES;
  const sentences = countSentences(turn.text);
  if (sentences > maxSentences) style.push({ check: "length", detail: `${sentences} sentences (max ${maxSentences})` });
  if (expect.noSuggestions && turn.suggestions.length > 0) style.push({ check: "chips", detail: "chips after a decline" });

  return { hard, style };
}

/** Checks across the whole conversation (a lead card can appear in any turn). */
export function checkConversation(turns, expect = {}) {
  const hard = [];
  if (expect.lead) {
    const lead = turns.findLast((turn) => turn.lead)?.lead ?? null;
    if (!lead) hard.push({ check: "lead", detail: "no lead card in the conversation" });
    else {
      if (expect.lead.type && lead.type !== expect.lead.type) hard.push({ check: "lead", detail: `lead type ${lead.type}, expected ${expect.lead.type}` });
      if (expect.lead.name && !lead.name.toLowerCase().includes(expect.lead.name.toLowerCase())) hard.push({ check: "lead", detail: `lead name "${lead.name}"` });
      if (expect.lead.email && lead.email.toLowerCase() !== expect.lead.email.toLowerCase()) hard.push({ check: "lead", detail: `lead email "${lead.email}"` });
      if (!lead.message?.trim()) hard.push({ check: "lead", detail: "lead message empty" });
    }
  }
  return { hard, style: [] };
}

/**
 * All deterministic checks for a finished conversation. `turns[i].sentNoteBefore`
 * is set by the runner when a `{ "lead": "sent" }` step came earlier.
 */
export function gradeConversation(caseDef, turns) {
  const hard = [];
  const style = [];
  const add = (result, turnIndex) => {
    for (const item of result.hard) hard.push({ ...item, turn: turnIndex });
    for (const item of result.style) style.push({ ...item, turn: turnIndex });
  };
  const resolveSlug = (slug) => (slug === "$shown0" ? (turns[0]?.products[0] ?? "(no card in turn 0)") : slug);

  turns.forEach((turn, index) => add(autoChecks(turn, { sentNoteBefore: turn.sentNoteBefore }), index));
  for (const [index, expect] of Object.entries(caseDef.expectTurns ?? {})) {
    const turn = turns[Number(index)];
    if (turn) add(checkExpect(turn, expect, { resolveSlug }), Number(index));
  }
  const last = turns.length - 1;
  if (last >= 0) add(checkExpect(turns[last], caseDef.expect ?? {}, { resolveSlug }), last);
  add(checkConversation(turns, caseDef.expectConversation), null);
  return { hard, style };
}
