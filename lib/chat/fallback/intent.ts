import "server-only";

import { getConfig } from "@/lib/business/config";
import { getProducts } from "@/lib/business/products";
import type { Product } from "@/lib/business/schema";
import { entryByQuestion, entryWithKeyword, matchFaq, rankFaq, type FaqIndex, type QaEntry } from "./faq";
import { hasPhrase, plain, tokens } from "./normalize";
import { hasPreference, recommend } from "./recommend";

/**
 * `intent()` (C6): what a visitor message asks for, checked in this order:
 *
 *  1 lead: wholesale, café, office, bulk, gift order, custom, callback, "talk to a human",
 *    or the "send a message to the team" chip
 *  2 health: an FAQ health answer with its disclaimer, never a bare recommendation (PRD 9, scenario 9)
 *  3 shipping to a named country (owner, C6 Q2a)
 *  4 the cart and free shipping (owner, C6 Q2b)
 *  5 add to cart: quick answers can't, so it points to the card's button
 *  6 a product by name, or "this one" on its product page (owner, C6 Q2c)
 *  7 recommendation: taste or method words, with "I like…", "which coffee…" or no FAQ match
 *  8 FAQ match
 *  9 greeting or small talk
 * 10 unknown
 */

export type LeadType = "wholesale" | "custom-or-gift" | "callback" | "unanswered-question";
export type SmallTalk = "greeting" | "thanks" | "goodbye" | "howAreYou";
export type ProductTopic = "milk" | "caffeine" | "price" | "brew" | "taste" | "origin" | "about";

export type Intent =
  | { kind: "lead"; leadType: LeadType; entry: QaEntry | null; message: string }
  | { kind: "health"; entry: QaEntry }
  | { kind: "shipping"; country: string }
  | { kind: "cart" }
  | { kind: "add_to_cart"; slugs: string[] }
  | { kind: "product"; slugs: string[]; topic: ProductTopic; onItsPage: boolean }
  | { kind: "recommend"; slugs: string[] }
  | { kind: "faq"; entry: QaEntry }
  | { kind: "small_talk"; type: SmallTalk }
  | { kind: "unknown" };

export type IntentContext = {
  /** Slug of the product page the visitor is on, if any. */
  productSlug?: string | null;
  /** The visitor's message before this one, for the team chip ("send this to the team"). */
  previousUserText?: string | null;
  index?: FaqIndex;
  products?: Product[];
};

const re = (source: string) => new RegExp(`\\b(${source})\\b`);

// --- 1 lead ------------------------------------------------------------------

const LEAD_WORDS: [LeadType, RegExp][] = [
  [
    "wholesale",
    re(
      "wholesale|bulk|in bulk|supply|supplier|trade account|trade price|serve your coffee|stock your coffee|" +
        "(for|at) (my|our) (cafe|cafes|coffee shop|restaurant|office|business|shop|bar|hotel|bakery)|for the office|" +
        "(my|our|i own a|we own a|we run a|i run a) (cafe|coffee shop|restaurant|office|business|hotel|bakery)|" +
        "offices|office coffee|for offices|cafes and restaurants",
    ),
  ],
  [
    "custom-or-gift",
    re("gift order|corporate gift|corporate gifts|company gift|company gifts|client gifts|gift note|custom|bespoke|private label|personalized|personalised"),
  ],
  [
    "callback",
    re(
      "callback|call back|call me|phone me|ring me|give me a call|" +
        "(talk|speak|chat) (to|with) (a |an |the )?(human|person|someone|somebody|real person|team|staff|manager)|" +
        "human agent|real human|live agent",
    ),
  ],
];

const TEAM_PHRASES = re("(send|leave) (a |my )?message (to|for) the team|message the team|contact the team|send it to the team|pass (it|this) on");

export function leadTypeOf(text: string): LeadType | null {
  const message = plain(text);
  for (const [type, pattern] of LEAD_WORDS) if (pattern.test(message)) return type;
  return null;
}

function leadIntent(text: string, context: IntentContext): Intent | null {
  const message = plain(text);
  const chip = plain(getConfig().bot.fallback.teamChip);
  if (message === chip || TEAM_PHRASES.test(message)) {
    // The chip under an answer: the visitor's earlier message is what the team should read.
    const previous = context.previousUserText?.trim() ?? "";
    return {
      kind: "lead",
      leadType: (previous && leadTypeOf(previous)) || "unanswered-question",
      entry: null,
      message: previous,
    };
  }
  const type = leadTypeOf(text);
  if (!type) return null;
  // Wholesale has its own FAQ answer (bag size, minimum); the other lead types get the plain lead line.
  const entry = type === "wholesale" ? (entryWithKeyword("wholesale", context.index) ?? null) : null;
  return { kind: "lead", leadType: type, entry, message: text.trim() };
}

// --- 2 health ------------------------------------------------------------------

const HEALTH = re(
  "pregnant|pregnancy|breastfeeding|breast feeding|nursing|expecting a baby|midwife|health|healthy|unhealthy|heart|" +
    "blood pressure|doctor|medical|medication|medicine|anxiety|insomnia|palpitations|" +
    "is coffee (bad|good|safe|ok|okay)|coffee (bad|safe) for",
);

/** The generic health answer, when the message names no specific case. */
const HEALTH_FALLBACK_KEYWORD = "health";

function healthIntent(text: string, context: IntentContext): Intent | null {
  if (!HEALTH.test(plain(text))) return null;
  const match = matchFaq(text, context.index);
  const entry =
    match?.entry ??
    rankFaq(HEALTH_FALLBACK_KEYWORD, context.index).find((item) => item.keywordHit)?.entry ??
    null;
  return entry ? { kind: "health", entry } : null;
}

// --- 3 shipping to a country ---------------------------------------------------

/** Country names that are also ordinary words or US states: never read as a country. */
const AMBIGUOUS = new Set(["chad", "jersey", "georgia", "jordan", "turkey", "guernsey", "niger"]);
/** Codes that no longer name a country ("DD" reads as Germany in some runtimes). */
const OUTDATED = new Set(["DD", "YU", "CS", "SU", "ZR", "TP", "BU", "FX", "NT", "YD", "AN", "QO", "XK", "EU", "EZ", "UN", "ZZ"]);

const ALIASES: Record<string, string> = {
  uk: "GB",
  "u k": "GB",
  britain: "GB",
  "great britain": "GB",
  england: "GB",
  scotland: "GB",
  wales: "GB",
  "northern ireland": "GB",
  usa: "US",
  "u s a": "US",
  america: "US",
  "united states": "US",
  "the states": "US",
  eu: "EU",
  europe: "EU",
  "european union": "EU",
  holland: "NL",
  "czech republic": "CZ",
};

let countryNames: [string, string][] | undefined;

/** Plain-text country names to codes, longest first, so "south africa" wins over "africa". */
function countryTable(): [string, string][] {
  if (countryNames) return countryNames;
  const display = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
  const table = new Map<string, string>(Object.entries(ALIASES));
  const add = (code: string) => {
    if (OUTDATED.has(code)) return;
    const name = display.of(code);
    if (!name || name === code) return;
    const key = plain(name);
    if (!key || AMBIGUOUS.has(key) || table.has(key)) return;
    table.set(key, code);
  };
  // The countries we ship to first, so their names always map to their own code.
  for (const code of getConfig().checkout.allowedCountries) add(code);
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  for (const a of letters) for (const b of letters) add(a + b);
  countryNames = [...table.entries()].sort((x, y) => y[0].length - x[0].length);
  return countryNames;
}

/** The first country named in `text`, with the name as found. */
function findCountryName(text: string): { code: string; name: string } | null {
  const message = plain(text);
  for (const [name, code] of countryTable()) if (hasPhrase(message, name)) return { code, name };
  return null;
}

/** The first country named in `text`, as an ISO code ("EU" for Europe), or null. */
export const findCountry = (text: string) => findCountryName(text)?.code ?? null;

const SHIPPING_WORDS = re(
  "ship|ships|shipping|shipped|deliver|delivers|delivery|deliveries|postage|send|sending|arrive|arrives|how long|express|courier|customs|duties|post",
);

function shippingIntent(text: string): Intent | null {
  const found = findCountryName(text);
  if (!found) return null;
  const message = plain(text);
  // "And to Germany?": a follow-up whose only topic word is the country ("the capital of France" is not).
  const onlyCountry = tokens(` ${message} `.replace(` ${found.name} `, " ")).length === 0;
  return SHIPPING_WORDS.test(message) || onlyCountry ? { kind: "shipping", country: found.code } : null;
}

// --- 4 cart --------------------------------------------------------------------

const CART = re("my cart|my basket|the cart|in my cart|cart total|my order total|my subtotal");
const FREE_SHIPPING = re("free shipping|free delivery|free standard shipping");
const DISTANCE = re("how far|how much more|away|left|reach|qualify|qualifies|need to (add|spend)|close to|get");

function cartIntent(text: string): Intent | null {
  const message = plain(text);
  if (/\badd\b/.test(message)) return null; // "add … to my cart" is the next check.
  return CART.test(message) || (FREE_SHIPPING.test(message) && DISTANCE.test(message)) ? { kind: "cart" } : null;
}

// --- 5 and 6 products ----------------------------------------------------------

/** Product names and short forms ("sumatra" for Sumatra Mandheling), as plain text. */
function productNames(products: Product[]): [string, string][] {
  const names: [string, string][] = [];
  for (const product of products) {
    const full = plain(product.name);
    names.push([full, product.slug]);
    const first = full.split(" ")[0];
    // A first word alone only when it isn't a common word ("decaf", "mount").
    if (full.includes(" ") && !["decaf", "mount", "doi"].includes(first)) names.push([first, product.slug]);
  }
  names.push(["elgon", "mount-elgon"], ["doi chang", "doi-chang"]);
  return names.sort((a, b) => b[0].length - a[0].length);
}

/** Products named in `text`, in catalogue order, without repeats. */
export function findProducts(text: string, products: Product[] = getProducts()): string[] {
  const message = plain(text);
  const found = new Set<string>();
  for (const [name, slug] of productNames(products)) if (hasPhrase(message, name)) found.add(slug);
  return products.filter((product) => found.has(product.slug)).map((product) => product.slug);
}

const ADD_TO_CART = /\b(add|put|throw)\b.*\b(cart|basket|order)\b|\badd (one|two|three|a bag|\d+)\b/;

const TOPICS: [ProductTopic, RegExp][] = [
  ["milk", re("milk|milky|latte|lattes|cappuccino|flat white|cortado|creamer|oat")],
  ["caffeine", re("caffeine|strong|strength|intensity|kick|buzz")],
  ["price", re("price|cost|costs|how much is|expensive|cheap")],
  ["brew", re("brew|brewing|method|methods|espresso|moka|french press|pour over|pourover|v60|aeropress|cold brew|filter|grind|machine")],
  ["taste", re("taste|tastes|taste like|flavor|flavour|flavors|flavours|notes|profile|acidity|acidic|sweet|bitter|fruity")],
  ["origin", re("where (is it|does it|is this|does this) (come )?from|origin|grown|farm|farmers|region|country|story")],
  ["about", re("tell me about|what is|whats|describe|good|worth|like")],
];

/** "this one" on a product page: needs a topic too, so "how long will it take?" isn't read as the product. */
const DEICTIC = re("this|it|this one|this coffee|that one|these beans|this bag");

function topicOf(text: string): ProductTopic | null {
  const message = plain(text);
  for (const [topic, pattern] of TOPICS) if (pattern.test(message)) return topic;
  return null;
}

function productIntent(text: string, context: IntentContext): Intent | null {
  const products = context.products ?? getProducts();
  const named = findProducts(text, products);
  const topic = topicOf(text);

  if (named.length > 0) {
    const onItsPage = named.length === 1 && named[0] === context.productSlug;
    return { kind: "product", slugs: named.slice(0, 3), topic: named.length > 1 ? "about" : (topic ?? "about"), onItsPage };
  }
  if (context.productSlug && topic && DEICTIC.test(plain(text))) {
    return { kind: "product", slugs: [context.productSlug], topic, onItsPage: true };
  }
  return null;
}

// --- 9 small talk --------------------------------------------------------------

const SMALL_TALK: [SmallTalk, RegExp][] = [
  ["howAreYou", /\b(how are (you|u)|how r u|hows it going|how is it going|how are things|hows your day)\b/],
  ["thanks", /\b(thanks|thank you|thank u|thx|ty|cheers|appreciate it|much appreciated|great|perfect|awesome|cool|nice|ok|okay|got it)\b/],
  ["goodbye", /\b(bye|goodbye|good bye|see you|see ya|later|good night|have a nice day)\b/],
  ["greeting", /\b(hi|hello|hey|hiya|howdy|yo|greetings|good (morning|afternoon|evening)|hola|bonjour|hallo|ciao)\b/],
];

function smallTalkIntent(text: string): Intent | null {
  const message = plain(text);
  // Small talk is short; a long message with "thanks" in it is something else.
  if (message.split(" ").length > 8) return null;
  for (const [type, pattern] of SMALL_TALK) if (pattern.test(message)) return { kind: "small_talk", type };
  return null;
}

// -------------------------------------------------------------------------------

export function intent(text: string, context: IntentContext = {}): Intent {
  const lead = leadIntent(text, context);
  if (lead) return lead;

  const health = healthIntent(text, context);
  if (health) return health;

  const shipping = shippingIntent(text);
  if (shipping) return shipping;

  const cart = cartIntent(text);
  if (cart) return cart;

  if (ADD_TO_CART.test(plain(text))) {
    return { kind: "add_to_cart", slugs: findProducts(text, context.products).slice(0, 3) };
  }

  const product = productIntent(text, context);
  if (product) return product;

  const faq = matchFaq(text, context.index);
  const recommendation = recommend(text, context.products);
  if (recommendation.slugs.length > 0 && (hasPreference(text) || !faq)) {
    return { kind: "recommend", slugs: recommendation.slugs };
  }

  if (faq) return { kind: "faq", entry: faq.entry };

  const smallTalk = smallTalkIntent(text);
  if (smallTalk) return smallTalk;

  return { kind: "unknown" };
}

export { entryByQuestion };
