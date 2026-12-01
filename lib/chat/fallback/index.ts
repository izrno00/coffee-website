import "server-only";

// Quick answers mode (C6, Tech.md 7.9): scripted replies from the FAQ and the
// catalogue when the AI can't be used. Same protocol as an AI turn.

export { answerOf, faqIndex, matchFaq, rankFaq, relatedQuestions, type FaqMatch, type QaEntry } from "./faq";
export { findCountry, findProducts, intent, type Intent } from "./intent";
export { looksNonEnglish, normalize, plain, tokens } from "./normalize";
export { recommend } from "./recommend";
export { chunkText, emitFallback, fallbackTurn, type FallbackInput } from "./turn";
