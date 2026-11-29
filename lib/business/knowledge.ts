import "server-only";

import fs from "node:fs";
import path from "node:path";
import { getConfig } from "./config";
import { brewMethodLabel, formatDayRange, formatList, formatPrice, roastLabel } from "./format";
import { getProducts } from "./products";

const BUSINESS_ID = process.env.BUSINESS_ID ?? "brew-and-bean";
const KNOWLEDGE_DIR = path.join(process.cwd(), "business", BUSINESS_ID, "knowledge");

/** Read in this order and joined into Mila's knowledge (Chat-roadmap C1). */
const KNOWLEDGE_FILES = [
  "brand.md",
  "recommendations.md",
  "brewing.md",
  "shipping-and-policies.md",
  "faq.md",
] as const;

// ---------------------------------------------------------------------------
// Placeholders: {{path.in.config}} or {{path.in.config | filter}}
// ---------------------------------------------------------------------------

const PLACEHOLDER = /\{\{\s*([^}|]+?)\s*(?:\|\s*([^}]+?)\s*)?\}\}/g;

type Filter = (value: unknown, where: string) => string;

const FILTERS: Record<string, Filter> = {
  /** 6.95 -> "$6.95", 45 -> "$45.00" (UI-rules A11). */
  money: (value, where) => {
    if (typeof value !== "number") throw new Error(`${where}: "money" needs a number.`);
    return formatPrice(value);
  },
  /** [3, 5] -> "3 to 5" (business-day ranges). */
  range: (value, where) => {
    if (!Array.isArray(value) || value.length !== 2 || !value.every((n) => typeof n === "number")) {
      throw new Error(`${where}: "range" needs a [min, max] pair of numbers.`);
    }
    return formatDayRange(value as [number, number]);
  },
  /** ["Monday", "Thursday"] -> "Monday and Thursday". */
  list: (value, where) => {
    if (!Array.isArray(value) || value.length === 0) {
      throw new Error(`${where}: "list" needs a non-empty list.`);
    }
    return formatList(value.map(String));
  },
};

function lookup(source: unknown, dottedPath: string): unknown {
  let current = source;
  for (const key of dottedPath.split(".")) {
    if (current === null || typeof current !== "object" || !(key in current)) return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

/**
 * Fills `{{…}}` placeholders from the business config. An unknown path, an
 * unknown filter or an object without a filter throws, so a typo fails the build.
 */
export function renderPlaceholders(text: string, file: string): string {
  const config = getConfig();

  return text.replace(PLACEHOLDER, (match, rawPath: string, rawFilter?: string) => {
    const where = `${BUSINESS_ID}/knowledge/${file}: ${match}`;
    const value = lookup(config, rawPath);
    if (value === undefined) throw new Error(`${where}: unknown config path "${rawPath}".`);

    if (rawFilter) {
      const filter = FILTERS[rawFilter];
      if (!filter) {
        throw new Error(
          `${where}: unknown filter "${rawFilter}". Use one of: ${Object.keys(FILTERS).join(", ")}.`,
        );
      }
      return filter(value, where);
    }

    if (typeof value === "string" || typeof value === "number") return String(value);
    throw new Error(`${where}: "${rawPath}" is not text or a number; add a filter.`);
  });
}

/** Removes HTML comments (FAQ match keywords, notes for editors) and tidies blank lines. */
function stripComments(text: string): string {
  return text
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function readKnowledgeFile(file: string): string {
  const fullPath = path.join(KNOWLEDGE_DIR, file);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Missing knowledge file ${BUSINESS_ID}/knowledge/${file}.`);
  }
  const raw = fs.readFileSync(fullPath, "utf-8").replace(/\r\n/g, "\n");
  if (raw.includes("—")) {
    throw new Error(`${BUSINESS_ID}/knowledge/${file} contains an em dash. Rewrite the sentence (owner rule).`);
  }
  return raw;
}

// ---------------------------------------------------------------------------
// Knowledge
// ---------------------------------------------------------------------------

let knowledgeCache: string | undefined;

/** The five knowledge files in order, placeholders rendered, comments stripped. */
export function getKnowledge(): string {
  if (knowledgeCache) return knowledgeCache;

  knowledgeCache = KNOWLEDGE_FILES.map((file) =>
    stripComments(renderPlaceholders(readKnowledgeFile(file), file)),
  ).join("\n\n");
  return knowledgeCache;
}

// ---------------------------------------------------------------------------
// FAQ entries (for the C6 quick answers matcher)
// ---------------------------------------------------------------------------

export type FaqEntry = { question: string; answer: string; keywords: string[] };

const MATCH_COMMENT = /<!--\s*match:\s*([\s\S]*?)\s*-->/;

let faqCache: FaqEntry[] | undefined;

/**
 * Parses `faq.md`: each entry is `## Question?`, a short answer and an
 * optional `<!-- match: keyword, keyword -->` line. Text before the first
 * entry (the file's title) is ignored. A malformed entry throws.
 */
export function getFaqEntries(): FaqEntry[] {
  if (faqCache) return faqCache;

  const file = "faq.md";
  const raw = renderPlaceholders(readKnowledgeFile(file), file);
  const sections = raw.split(/^## /m).slice(1);
  const seen = new Set<string>();

  faqCache = sections.map((section, index) => {
    const [heading, ...rest] = section.split("\n");
    const question = heading.trim();
    const where = `${BUSINESS_ID}/knowledge/${file}, entry ${index + 1} ("${question}")`;

    if (!question.endsWith("?")) throw new Error(`${where}: the heading must be a question ending in "?".`);
    if (seen.has(question.toLowerCase())) throw new Error(`${where}: duplicate question.`);
    seen.add(question.toLowerCase());

    const body = rest.join("\n");
    const comments = body.match(/<!--[\s\S]*?-->/g) ?? [];
    let keywords: string[] = [];
    for (const comment of comments) {
      const match = MATCH_COMMENT.exec(comment);
      if (!match) continue;
      if (keywords.length > 0) throw new Error(`${where}: only one match line per entry.`);
      keywords = match[1]
        .split(",")
        .map((keyword) => keyword.trim().toLowerCase())
        .filter(Boolean);
      if (keywords.length === 0) throw new Error(`${where}: the match line has no keywords.`);
    }

    const answer = stripComments(body);
    if (!answer) throw new Error(`${where}: the answer is empty.`);
    if (/^#/m.test(answer)) throw new Error(`${where}: use "## " for questions and no other headings.`);

    return { question, answer, keywords };
  });

  if (faqCache.length === 0) throw new Error(`${BUSINESS_ID}/knowledge/${file} has no "## Question?" entries.`);
  return faqCache;
}

// ---------------------------------------------------------------------------
// Catalogue (what Mila reads about the 12 products)
// ---------------------------------------------------------------------------

let catalogueCache: string | undefined;

/**
 * A compact Markdown rendering of the catalogue for Mila's prompt. The
 * product files stay the single source for both the Shop and Mila (PRD 5).
 */
export function getCatalogue(): string {
  if (catalogueCache) return catalogueCache;

  const entries = getProducts().map((product) => {
    const { details } = product;
    const flags = [product.isNew ? "new flavor" : null, product.featured ? "featured" : null]
      .filter(Boolean)
      .join(", ");
    return [
      `### ${product.name} (slug: ${product.slug})`,
      `${product.origin}, ${product.region} · ${roastLabel(product.roast)} · ${product.sizeGrams} g · ${formatPrice(product.price)}${flags ? ` · ${flags}` : ""}`,
      `Notes: ${product.notes.join(", ")}. Brew: ${product.brewMethods.map(brewMethodLabel).join(", ")}. Intensity ${product.intensity}, aroma ${product.aroma}, caffeine ${product.caffeine} (out of 100).`,
      // The site's description paragraph is left out: it repeats the notes and story (token budget).
      `Story: ${details.story}`,
      `Suits: ${details.suits} Not for: ${details.notFor}`,
      `With milk: ${details.withMilk}`,
    ].join("\n");
  });

  catalogueCache = `## Catalogue (${entries.length} coffees)\n\n${entries.join("\n\n")}`;
  return catalogueCache;
}

/**
 * Loads and validates the whole business folder: config, products and
 * knowledge (Tech.md 4.1). Called from the root layout, so any mistake in
 * these files fails `next build` with a readable message.
 */
export function validateBusiness(): void {
  getConfig();
  getProducts();
  getKnowledge();
  getFaqEntries();
  getCatalogue();
}
