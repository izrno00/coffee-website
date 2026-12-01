import "server-only";

/**
 * Text normalizing for quick answers mode (C6). Pure functions, no I/O.
 *
 * - `plain()`: lowercase, accents and punctuation removed, single spaces.
 *   Used for phrase patterns ("french press", "no caffeine").
 * - `tokens()`: `plain()` words without stopwords, lightly stemmed. Used to
 *   score FAQ entries ("Beans shipped?" -> ["bean", "ship"]).
 */

/** Function words that carry no topic. "no" and "not" are here too: FAQ scoring ignores negation. */
const STOPWORDS = new Set(
  (
    "a an the and or but if so then than to of in on at by for with from about as into onto over under " +
    "is are was were be been being am do does did doing done have has had having " +
    "i me my mine myself we us our ours you your yours it its this that these those there here " +
    "he she him her his they them their what which who whom whose when where why how " +
    "can could would should will shall may might must " +
    "please pls hi hello hey ok okay yes yeah no not just also too very really quite much many some any " +
    "get got want need like know tell let make im ive id ill youre dont doesnt didnt cant cannot wont isnt arent " +
    "whats hows wheres thats theres lets one"
  ).split(" "),
);

/** "Café, s'il vous plaît!" -> "cafe sil vous plait". */
export function plain(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Light stemming so plurals and simple verb forms meet:
 * "beans" -> "bean", "shipping" -> "ship", "roasted" -> "roast", "store" -> "stor".
 * Only consistency matters: both the message and the FAQ go through it.
 */
export function stem(word: string): string {
  if (word.length <= 3 || /\d/.test(word)) return word;
  let s = word;

  if (s.endsWith("ies") && s.length > 4) s = `${s.slice(0, -3)}y`;
  else if (/(sses|ches|shes|xes)$/.test(s)) s = s.slice(0, -2);
  else if (s.endsWith("s") && !/(ss|us|is)$/.test(s)) s = s.slice(0, -1);

  if (s.endsWith("ing") && s.length >= 6) {
    s = s.slice(0, -3);
    if (/([^aeiouls])\1$/.test(s)) s = s.slice(0, -1); // shipp -> ship
  } else if (s.endsWith("ed") && s.length >= 6) {
    s = s.slice(0, -2);
    if (/([^aeiouls])\1$/.test(s)) s = s.slice(0, -1);
  }

  if (s.endsWith("e") && s.length > 3) s = s.slice(0, -1);
  return s;
}

export const isStopword = (word: string) => STOPWORDS.has(word);

/** Topic words of `text`, in order, stemmed. Repeats are kept. */
export function tokens(text: string): string[] {
  const words = plain(text).split(" ").filter(Boolean);
  return words.filter((word) => !STOPWORDS.has(word)).map(stem);
}

/** `tokens()` joined with spaces: "Do you ship to the UK?" -> "ship uk". */
export const normalize = (text: string) => tokens(text).join(" ");

/** Whether `text` contains `phrase` as whole words (both already `plain()`). */
export function hasPhrase(text: string, phrase: string): boolean {
  return ` ${text} `.includes(` ${phrase} `);
}

/**
 * A small, stable hash (FNV-1a) of the message, used to pick a small-talk
 * variant deterministically, so tests are stable (C6 brief).
 */
export function hashText(text: string): number {
  let hash = 0x811c9dc5;
  for (const char of plain(text)) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

const FOREIGN_WORDS = new Set(
  (
    // German
    "ich du wir ihr sie nicht und ist sind habe haben kaffee bitte danke wie welche welcher welches mit fur " +
    "kann konnen versand lieferung eine einen der das dem auch mein meine meinen gibt gut milch bohnen " +
    // Spanish
    "el los las una uno que por para tienen tiene quiero gracias hola como envio envian puedo leche esta estoy cual " +
    "cuanto cuesta granos tambien " +
    // French
    // ("pour", "grains" and "costa" are left out: English words or Costa Rica.)
    "les des une est je vous nous avec pas merci bonjour livraison lait quel quelle cest jaime voudrais " +
    "combien avez aussi " +
    // Italian
    "gli sono vorrei grazie ciao spedizione buongiorno quanto avete chicchi anche della"
  ).split(" "),
);

/**
 * A rough check for a message in another language (owner, C6 Q5): German,
 * Spanish, French and Italian function words, or mostly non-Latin letters.
 * Quick answers are English only, so Mila says so.
 */
export function looksNonEnglish(text: string): boolean {
  // Spanish question and exclamation marks, ñ, ß and œ don't occur in English.
  if (/[¿¡ñßœ]/i.test(text)) return true;
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  const latin = text.match(/[a-zÀ-ɏ]/giu)?.length ?? 0;
  if (letters >= 3 && latin / letters < 0.5) return true;

  const words = plain(text).split(" ").filter(Boolean);
  if (words.length === 0) return false;
  const foreign = words.filter((word) => FOREIGN_WORDS.has(word)).length;
  return foreign >= 2 || (foreign >= 1 && words.length <= 2 && foreign / words.length >= 0.5);
}
