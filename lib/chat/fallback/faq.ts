import "server-only";

import { getFaqEntries, getQuickAnswerEntries, type FaqEntry } from "@/lib/business/knowledge";
import { tokens } from "./normalize";

/**
 * `matchFaq()` (C6): scores every question and answer entry against the
 * visitor's message by token overlap with its question plus its `match:`
 * keywords, where keywords weigh more. Entries come from `faq.md` and the
 * quick-answers-only `quick-answers.md` (owner, C6 Q1).
 */

export type QaEntry = FaqEntry & { source: "faq" | "quick" };

type Indexed = {
  entry: QaEntry;
  question: Set<string>;
  /** The question's tokens joined, for the exact-match bonus. */
  normalized: string;
  /** Each keyword as its tokens; a keyword counts only when all of them are in the message. */
  phrases: string[][];
  /** Question and keyword tokens together, for `relatedQuestions()`. */
  all: Set<string>;
};

export type FaqIndex = { items: Indexed[]; idf: Map<string, number>; relatedIdf: Map<string, number> };

/** Points per message token covered by a keyword. */
const KEYWORD_WEIGHT = 3;
/**
 * Words almost every coffee question has ("coffee", "beans", "order"). As a
 * keyword they count 1, not 3, and in a question they count nothing, so "which
 * coffee" doesn't match every message with "coffee" in it.
 */
const GENERIC = new Set(["coffe", "bean", "bag", "order", "cup"]);
const GENERIC_WEIGHT = 1;
/** Extra point for each keyword of two or more words found whole ("espresso machine"). */
const PHRASE_BONUS = 1;
/** Question words count less than keywords: one rare question word alone is not a match. */
const QUESTION_WEIGHT = 0.6;
/** The message is the question itself (a follow-up chip, or the visitor typed it as is). */
const EXACT_BONUS = 10;
/**
 * The lowest score that counts as a match: one keyword word, or two specific
 * question words. Tuned with the golden tests (fallback.test.ts).
 */
export const FAQ_THRESHOLD = 3;

/** log(1 + N / df): words in many questions ("coffee", "order") count little. */
function idfOf(sets: Set<string>[]): Map<string, number> {
  const df = new Map<string, number>();
  for (const set of sets) for (const token of set) df.set(token, (df.get(token) ?? 0) + 1);
  const idf = new Map<string, number>();
  for (const [token, count] of df) idf.set(token, Math.log(1 + sets.length / count));
  return idf;
}

export function buildIndex(entries: QaEntry[]): FaqIndex {
  const items = entries.map((entry) => {
    const questionTokens = tokens(entry.question);
    const question = new Set(questionTokens);
    const phrases = entry.keywords.map(tokens).filter((phrase) => phrase.length > 0);
    return { entry, question, normalized: questionTokens.join(" "), phrases, all: new Set([...question, ...phrases.flat()]) };
  });
  return {
    items,
    idf: idfOf(items.map((item) => item.question)),
    relatedIdf: idfOf(items.map((item) => item.all)),
  };
}

let defaultIndex: FaqIndex | undefined;

/** Both files, FAQ first (it wins ties). */
export function faqIndex(): FaqIndex {
  defaultIndex ??= buildIndex([
    ...getFaqEntries().map((entry) => ({ ...entry, source: "faq" as const })),
    ...getQuickAnswerEntries().map((entry) => ({ ...entry, source: "quick" as const })),
  ]);
  return defaultIndex;
}

export type FaqMatch = { entry: QaEntry; score: number; keywordHit: boolean };

/** Every entry with a score above 0, best first. Ties keep file order. */
export function rankFaq(text: string, index: FaqIndex = faqIndex()): FaqMatch[] {
  const messageTokens = tokens(text);
  const message = new Set(messageTokens);
  if (message.size === 0) return [];
  const normalized = messageTokens.join(" ");

  const scored = index.items.map((item, order) => {
    const covered = new Set<string>();
    let bonus = 0;
    for (const phrase of item.phrases) {
      if (!phrase.every((token) => message.has(token))) continue;
      for (const token of phrase) covered.add(token);
      if (phrase.length > 1) bonus += PHRASE_BONUS;
    }
    let keywordScore = 0;
    for (const token of covered) keywordScore += GENERIC.has(token) ? GENERIC_WEIGHT : KEYWORD_WEIGHT;

    // A word already counted as a keyword doesn't count again as a question word.
    let questionScore = 0;
    for (const token of message) {
      if (item.question.has(token) && !covered.has(token) && !GENERIC.has(token)) {
        questionScore += QUESTION_WEIGHT * (index.idf.get(token) ?? 0);
      }
    }

    const exact = normalized === item.normalized ? EXACT_BONUS : 0;
    const score = keywordScore + bonus + questionScore + exact;
    return { entry: item.entry, score, keywordHit: keywordScore >= KEYWORD_WEIGHT, order };
  });

  return scored
    .filter((match) => match.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map(({ entry, score, keywordHit }) => ({ entry, score, keywordHit }));
}

/** The best entry at or over the threshold, or null. */
export function matchFaq(text: string, index: FaqIndex = faqIndex()): FaqMatch | null {
  const best = rankFaq(text, index)[0];
  return best && best.score >= FAQ_THRESHOLD ? best : null;
}

/** The answer as Mila says it in quick answers mode. */
export const answerOf = (entry: FaqEntry) => entry.quick ?? entry.answer;

/** Up to `count` other questions that share the most specific words with `entry`. */
export function relatedQuestions(entry: FaqEntry, count: number, index: FaqIndex = faqIndex()): string[] {
  const self = index.items.find((item) => item.entry.question === entry.question);
  if (!self) return [];
  return index.items
    .filter((item) => item !== self)
    .map((item, order) => {
      let score = 0;
      for (const token of item.all) if (self.all.has(token)) score += index.relatedIdf.get(token) ?? 0;
      return { question: item.entry.question, score, order };
    })
    .filter((item) => item.score >= 2)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, count)
    .map((item) => item.question);
}

/** The first entry with this exact `match:` keyword. */
export function entryWithKeyword(keyword: string, index: FaqIndex = faqIndex()): QaEntry | undefined {
  return index.items.find((item) => item.entry.keywords.includes(keyword))?.entry;
}

/** Finds an entry by its exact question (for tests and fixed suggestions). */
export function entryByQuestion(question: string, index: FaqIndex = faqIndex()): QaEntry | undefined {
  return index.items.find((item) => item.entry.question === question)?.entry;
}
