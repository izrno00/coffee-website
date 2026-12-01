import "server-only";

import { getProducts } from "@/lib/business/products";
import type { BrewMethod, Product } from "@/lib/business/schema";
import { plain } from "./normalize";

/**
 * `recommend()` (C6): scores the catalogue from product frontmatter with
 * keyword groups (C6 brief table). A group word after "no", "not", "don't"
 * and the like counts against the group ("I don't like dark roasts").
 * Ties go to the lower `order`. Returns 1 or 2 slugs.
 */

type Group = {
  id: string;
  /** Whole-word patterns on `plain()` text. */
  words: RegExp;
  score: (product: Product) => number;
  /** The words already carry their meaning ("no caffeine"), so negation isn't checked. */
  ignoreNegation?: boolean;
};

const FRUITY_NOTE = /berry|currant|citrus|lemon|lime|orange|grapefruit|mandarin|apple|plum|peach|apricot|cherry|fruit|jasmine|floral|tropical|grape/i;
const SWEET_NOTE = /chocolate|cocoa|nut|almond|hazelnut|caramel|toffee|honey|sugar|maple|molasses|sweet/i;

const words = (list: string) => new RegExp(`\\b(${list})\\b`, "g");

const method = (id: BrewMethod, list: string): Group => ({
  id: `method:${id}`,
  words: words(list),
  score: (product) => (product.brewMethods.includes(id) ? 2 : 0),
});

const GROUPS: Group[] = [
  {
    id: "fruity",
    words: words("fruit|fruity|fruits|berry|berries|citrus|citrusy|floral|flowery|bright|tea like|tealike|light|lighter|light roast|juicy"),
    score: (product) => (product.roast === "light" ? 2 : 0) + product.notes.filter((note) => FRUITY_NOTE.test(note)).length,
  },
  {
    id: "chocolate",
    words: words("chocolate|chocolatey|chocolaty|cocoa|nutty|nuts|caramel|sweet|smooth|toffee|mellow"),
    score: (product) =>
      (product.roast === "medium" || product.roast === "medium-dark" ? 2 : 0) +
      product.notes.filter((note) => SWEET_NOTE.test(note)).length,
  },
  {
    id: "dark",
    words: words("strong|stronger|bold|dark|darker|dark roast|smoky|smokey|intense|robust"),
    score: (product) => (product.roast === "dark" ? 3 : product.roast === "medium-dark" ? 1 : 0),
  },
  {
    id: "milk",
    words: words("milk|milky|latte|lattes|cappuccino|cappuccinos|flat white|cortado|creamer|cream|oat milk"),
    // Darker roasts stand up to milk best (faq.md: Ipanema is our go-to for lattes).
    score: (product) =>
      (product.milkFriendly ? 2 : 0) + (product.milkFriendly && (product.roast === "medium-dark" || product.roast === "dark") ? 1 : 0),
  },
  {
    id: "decaf",
    words: words(
      "decaf|decaffeinated|caffeine free|no caffeine|less caffeine|low caffeine|without caffeine|caffeine sensitive|" +
        "sensitive to caffeine|cut down on caffeine|cut back on caffeine|sleep|pregnant|pregnancy|evening|at night|late at night|bedtime",
    ),
    score: (product) => (product.caffeine < 10 ? 6 : 0),
    ignoreNegation: true,
  },
  method("espresso", "espresso|espresso machine"),
  method("moka-pot", "moka|moka pot|stovetop|stove top|bialetti"),
  method("french-press", "french press|cafetiere|plunger|press pot"),
  method("pour-over", "pour over|pourover|v60|chemex|filter|drip|kalita"),
  method("aeropress", "aeropress|aero press"),
  method("cold-brew", "cold brew|coldbrew|iced coffee|iced"),
  {
    id: "beginner",
    words: words("beginner|beginners|new to coffee|just starting|first time|easy|everyday|forgiving|easy drinking|crowd pleaser|not sure"),
    score: (product) =>
      (product.roast === "medium" ? 2 : 0) + (/forgiving|everyday/i.test(`${product.details.suits} ${product.description}`) ? 1 : 0),
  },
  {
    id: "gift",
    words: words("gift|gifts|present|presents|birthday|christmas"),
    score: (product) => (product.isNew ? 2 : 0) + (product.featured ? 2 : 0),
  },
];

/** A group word right after one of these counts against the group. */
const NEGATION = /\b(no|not|dont|do not|without|hate|avoid|never|isnt|arent|nothing|less)( \w+){0,2} $/;

/** +1 when a group word is wanted, -1 when only unwanted ("not too dark"), 0 when absent. */
function groupSign(group: Group, text: string): number {
  let wanted = false;
  let unwanted = false;
  for (const match of text.matchAll(group.words)) {
    const before = `${text.slice(0, match.index)}`;
    if (!group.ignoreNegation && NEGATION.test(before)) unwanted = true;
    else wanted = true;
  }
  return wanted ? 1 : unwanted ? -1 : 0;
}

export type Recommendation = {
  /** 1 or 2 slugs, best first; empty when no group word was found. */
  slugs: string[];
  /** The groups that matched (for tests and debugging). */
  groups: string[];
};

export function recommend(text: string, products: Product[] = getProducts()): Recommendation {
  const message = plain(text);
  const active = GROUPS.map((group) => ({ group, sign: groupSign(group, message) })).filter(({ sign }) => sign !== 0);
  if (!active.some(({ sign }) => sign > 0)) return { slugs: [], groups: [] };

  const ranked = products
    .map((product) => ({
      product,
      score: active.reduce((sum, { group, sign }) => sum + sign * group.score(product), 0),
    }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.product.order - b.product.order);

  const [first, second] = ranked;
  if (!first) return { slugs: [], groups: active.map(({ group }) => group.id) };
  // A second coffee only when it is nearly as good a fit.
  const slugs = second && second.score >= first.score - 1 ? [first.product.slug, second.product.slug] : [first.product.slug];
  return { slugs, groups: active.filter(({ sign }) => sign > 0).map(({ group }) => group.id) };
}

/** Words that show the visitor wants a suggestion, not a fact ("I like…", "which coffee…"). */
const PREFERENCE = new RegExp(
  "\\b(i like|i love|i enjoy|i prefer|i want|i need|i m looking|im looking|looking for|recommend|recommendation|suggest|suggestion|" +
    "which coffee|what coffee|which one|which beans|what beans|what should i (get|buy|try|order)|something|anything|for me|" +
    "i drink|i take|i usually|i add|i hate|i dont like|i do not like|good for|best for|ideal for|perfect for|great for|works for|" +
    "help me (choose|pick|find)|ideas|gift for|a gift|present for|a present)\\b",
);

export const hasPreference = (text: string) => PREFERENCE.test(plain(text));
