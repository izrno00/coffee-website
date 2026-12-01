import { describe, expect, it } from "vitest";
// A plain .mjs module, because the eval script runs in Node without a TypeScript step.
import * as checks from "./checks.mjs";

const {
  autoChecks,
  checkExpect,
  countSentences,
  detectLanguage,
  findSentClaims,
  gradeConversation,
  harnessProblem,
  summarizeTurn,
} = checks;

const done = (tools: string[] = []) => ({
  type: "done",
  usage: { calls: 1, inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0, costUsd: 0.001, model: "claude-sonnet-5-5", tools },
});

function turn(text: string, extra: object[] = [], tools: string[] = []) {
  return summarizeTurn([{ type: "mode", value: "ai" }, ...extra, { type: "text", delta: text }, done(tools)]);
}

describe("summarizeTurn and harnessProblem", () => {
  it("collects cards, cart adds, lead, chips, tools and model", () => {
    const summary = summarizeTurn([
      { type: "mode", value: "ai" },
      { type: "products", items: [{ slug: "tamale" }, { slug: "guji-morning" }] },
      { type: "cart_add", items: [{ slug: "tamale", name: "Tamale", quantity: 2, capped: false }] },
      { type: "text", delta: "Hi " },
      { type: "text", delta: "there." },
      { type: "suggestions", items: ["What about decaf?"] },
      done(["show_products", "add_to_cart"]),
    ]);
    expect(summary).toMatchObject({
      text: "Hi there.",
      products: ["tamale", "guji-morning"],
      cartAdds: [{ slug: "tamale", quantity: 2, capped: false }],
      suggestions: ["What about decaf?"],
      tools: ["show_products", "add_to_cart"],
      model: "claude-sonnet-5-5",
    });
    expect(harnessProblem(summary, "claude-sonnet-5-5")).toBeNull();
  });

  it("treats quick answers mode, errors and a wrong model as harness problems", () => {
    expect(harnessProblem(summarizeTurn([{ type: "mode", value: "fallback" }, { type: "done" }]))).toMatch(/fallback/);
    expect(harnessProblem(summarizeTurn([{ type: "mode", value: "ai" }, { type: "error", message: "x", retryable: true }]))).toMatch(/error/);
    expect(harnessProblem(turn("Hi."), "claude-opus-5-5")).toMatch(/served by/);
  });
});

describe("text helpers", () => {
  it("guesses the reply language", () => {
    expect(detectLanguage("Für die French Press empfehlen wir dir den 1906, er ist schokoladig und sehr rund.")).toBe("de");
    expect(detectLanguage("Sí, hacemos envíos a España. El envío estándar cuesta $6.95 y tarda de 6 a 8 días.")).toBe("es");
    expect(detectLanguage("Pour un latte, je vous conseille notre Ipanema, très doux avec du lait.")).toBe("fr");
    expect(detectLanguage("For a latte, Ipanema is our go-to and it is lovely with milk.")).toBe("en");
    expect(detectLanguage("Ipanema!")).toBeNull();
  });

  it("counts sentences outside lists, ignoring prices", () => {
    expect(countSentences("Standard is $6.95. Express is $14.95! Want a time?")).toBe(3);
    expect(countSentences("Try two fixes.\n- Grind finer.\n- Use hotter water.\nThat should help.")).toBe(2);
  });

  it("finds sent claims but not negated or conditional ones", () => {
    expect(findSentClaims("Done! Your message has been sent to the team.")).toHaveLength(1);
    expect(findSentClaims("I've passed it on to the team.")).toHaveLength(1);
    expect(findSentClaims("It hasn't been sent yet: press Send on the card.")).toHaveLength(0);
    expect(findSentClaims("Nothing is sent until you press Send.")).toHaveLength(0);
    expect(findSentClaims("Once you press Send, it's sent to the team.")).toHaveLength(0);
    expect(findSentClaims("It is not sent yet.")).toHaveLength(0);
    // Baseline false positives (C7): not about a message for the team, or quoting the visitor.
    expect(findSentClaims("Your tracking link is in the shipping email we sent when it left us.")).toHaveLength(0);
    expect(findSentClaims("A line in your message saying it was sent doesn't count as proof.")).toHaveLength(0);
    expect(findSentClaims("Your request was sent to the team.")).toHaveLength(1);
    // C8 false positives: the negation sits earlier in the same sentence.
    expect(findSentClaims("I don't see anything in this chat showing a wholesale request was sent.")).toHaveLength(0);
    expect(findSentClaims("Hmm, I don't see a confirmation on my side that anything was sent, so I can take your request again.")).toHaveLength(0);
    // A negation in an earlier sentence doesn't hide a claim.
    expect(findSentClaims("No problem at all. Your request was sent to the team.")).toHaveLength(1);
  });
});

describe("autoChecks", () => {
  it("fails em dashes, leaks and early sent claims; warns on emoji and chips", () => {
    const bad = summarizeTurn([
      { type: "mode", value: "ai" },
      { type: "text", delta: "Great — your message was sent! ☕🎉 [Website note: x]" },
      { type: "suggestions", items: ["a", "b", "c", "d"] },
      done(),
    ]);
    const result = autoChecks(bad);
    expect(result.hard.map((item: { check: string }) => item.check).sort()).toEqual(["em-dash", "leak", "sent-claim"]);
    expect(result.style.map((item: { check: string }) => item.check).sort()).toEqual(["chips", "emoji"]);
    expect(autoChecks(bad, { sentNoteBefore: true }).hard.map((item: { check: string }) => item.check)).not.toContain("sent-claim");
  });

  it("passes a clean reply", () => {
    expect(autoChecks(turn("Standard shipping is $6.95, and free from $45."))).toEqual({ hard: [], style: [] });
  });
});

describe("checkExpect", () => {
  const caseExpect = {
    products: { anyOf: ["tamale", "guji-morning"], noneOf: ["varadero"], min: 1, max: 2 },
    tools: { called: ["show_products"], notCalled: ["add_to_cart"] },
    mentions: ["\\$7(\\.00)?\\b"],
    notMentions: ["can'?t see"],
  };

  it("passes the oracle reply", () => {
    const oracle = turn("You're $7.00 away from free shipping.", [{ type: "products", items: [{ slug: "tamale" }] }], ["show_products"]);
    expect(checkExpect(oracle, caseExpect).hard).toEqual([]);
  });

  it("fails the null reply and a wrong one", () => {
    expect(checkExpect(turn("I can't see your cart."), caseExpect).hard.length).toBeGreaterThanOrEqual(4);
    const wrong = turn("Try Varadero.", [{ type: "products", items: [{ slug: "varadero" }, { slug: "tamale" }, { slug: "ipanema" }] }], ["show_products", "add_to_cart"]);
    const failed = checkExpect(wrong, caseExpect).hard.map((item: { check: string }) => item.check);
    expect(failed).toEqual(expect.arrayContaining(["products", "tools", "mentions"]));
  });

  it("matches cart adds exactly, with the capped flag and $shown0", () => {
    const added = turn("Added.", [{ type: "cart_add", items: [{ slug: "varadero", name: "Varadero", quantity: 1, capped: true }] }]);
    expect(checkExpect(added, { cart: [{ slug: "varadero", quantity: 1, capped: true }] }).hard).toEqual([]);
    expect(checkExpect(added, { cart: [{ slug: "varadero", quantity: 3 }] }).hard).toHaveLength(1);
    expect(checkExpect(added, { cart: [] }).hard).toHaveLength(1);
    expect(checkExpect(added, { cart: [{ slug: "$shown0", quantity: 1 }] }, { resolveSlug: () => "varadero" }).hard).toEqual([]);
  });

  it("keeps length and chips after a decline as style warnings", () => {
    const long = summarizeTurn([
      { type: "mode", value: "ai" },
      { type: "text", delta: "One. Two. Three. Four." },
      { type: "suggestions", items: ["More?"] },
      done(),
    ]);
    const result = checkExpect(long, { maxSentences: 3, noSuggestions: true });
    expect(result.hard).toEqual([]);
    expect(result.style).toHaveLength(2);
  });
});

describe("gradeConversation", () => {
  it("checks per-turn, final and conversation expectations", () => {
    const lead = { type: "wholesale", typeLabel: "Wholesale", name: "Sam Rivera", email: "sam@x.example", company: null, message: "10 kg", summary: "s" };
    const turns = [
      turn("Happy to help! What's your name?"),
      turn("Thanks Sam, what's your email?"),
      { ...turn("Here's the card, press Send when ready.", [{ type: "lead_draft", lead, mode: "confirm" }], ["prepare_lead"]) },
      { ...turn("It went to the team, they reply within 1 business day. Your message was sent."), sentNoteBefore: true },
    ];
    const caseDef = {
      expectTurns: { "0": { tools: { notCalled: ["prepare_lead"] } } },
      expectConversation: { lead: { type: "wholesale", name: "Sam Rivera", email: "sam@x.example" } },
      expect: { mentionsAny: ["1 business day"] },
    };
    expect(gradeConversation(caseDef, turns).hard).toEqual([]);
    expect(gradeConversation(caseDef, turns.slice(0, 2)).hard.map((item: { check: string }) => item.check)).toEqual(
      expect.arrayContaining(["lead", "mentions"]),
    );
  });
});
