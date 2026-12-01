import "server-only";

/**
 * Splits Mila's trailing `<followups>q1 | q2 | q3</followups>` tag out of the
 * streamed text (Tech.md 7.8). Text passes straight through; only a tail that
 * could be the start of the tag, and trailing whitespace, is held back. The
 * tag itself never reaches the visitor. At the end of the turn the last
 * complete tag becomes the suggestions; a malformed tag is dropped silently.
 */

const OPEN = "<followups>";
const CLOSE = "</followups>";

export const MAX_SUGGESTIONS = 3;
export const MAX_SUGGESTION_CHARS = 60;

/** "a | b | c" -> ["a", "b", "c"]: trimmed, empty and long items dropped, at most 3. */
export function parseSuggestions(inner: string): string[] {
  return inner
    .split("|")
    .map((item) => item.trim().replace(/^["'“”]+|["'“”]+$/g, "").trim())
    .filter((item) => item.length > 0 && item.length <= MAX_SUGGESTION_CHARS && !item.includes("<"))
    .slice(0, MAX_SUGGESTIONS);
}

/** Length of the longest suffix of `text` that is a prefix of `tag` (the part we must hold back). */
function partialTagLength(text: string, tag: string): number {
  for (let length = Math.min(tag.length - 1, text.length); length > 0; length--) {
    if (text.endsWith(tag.slice(0, length))) return length;
  }
  return 0;
}

export class FollowupSplitter {
  /** Text not emitted yet: trailing whitespace and a possible tag start. */
  private pending = "";
  /** Inside a tag: what we have of it so far, `<followups>` included. */
  private tag: string | null = null;
  private suggestions: string[] | null = null;

  /** Feeds a text delta and returns the text that is safe to show now. */
  push(delta: string): string {
    let output = "";
    let input = delta;

    while (input) {
      if (this.tag !== null) {
        this.tag += input;
        input = "";
        const end = this.tag.indexOf(CLOSE);
        if (end === -1) break;
        const parsed = parseSuggestions(this.tag.slice(OPEN.length, end));
        if (parsed.length > 0) this.suggestions = parsed;
        // Anything after the closing tag is ordinary text again.
        input = this.tag.slice(end + CLOSE.length);
        this.tag = null;
        continue;
      }

      const text = this.pending + input;
      input = "";
      const start = text.indexOf(OPEN);
      if (start !== -1) {
        output += text.slice(0, start).replace(/\s+$/, "");
        this.pending = "";
        this.tag = OPEN;
        input = text.slice(start + OPEN.length);
        continue;
      }

      // Hold back a possible tag start, plus the whitespace in front of it.
      const hold = partialTagLength(text, OPEN);
      const safe = text.slice(0, text.length - hold);
      const trimmed = safe.replace(/\s+$/, "");
      output += trimmed;
      this.pending = safe.slice(trimmed.length) + text.slice(text.length - hold);
    }

    return output;
  }

  /**
   * Ends the turn. Held whitespace and a half-written or unclosed tag are
   * dropped. Returns the suggestions of the last complete tag, or null.
   */
  finish(): string[] | null {
    this.pending = "";
    this.tag = null;
    return this.suggestions;
  }
}
