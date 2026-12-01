import "server-only";

/**
 * The owner's rule: no em dashes in any copy, Mila's replies included
 * (owner, 2026-11-29). The prompt asks for none; this streaming filter
 * catches the odd slip before the text reaches the visitor.
 *
 * - "word — word", "word—word" and a spaced en dash "word – word" become "word, word".
 * - A dash at the start of a line (used as a bullet or an aside) is removed.
 * - En dashes in ranges ("3–5") are left alone; they aren't em dashes.
 *
 * Trailing spaces are held back between chunks, so a dash that arrives in
 * the next chunk can still swallow the space in front of it.
 */

const DASH = /([^\s]?)([ \t]*)(?:—|(?<=[ \t])–(?=[ \t]))[ \t]*/g;

function replaceDashes(text: string): string {
  return text.replace(DASH, (_match, before: string) => {
    // No visible character in front: start of the text or of a line.
    if (!before) return "";
    // Don't double up punctuation that's already there ("word,—" or "word.—").
    return /[,.;:!?]/.test(before) ? `${before} ` : `${before}, `;
  });
}

export class DashFilter {
  private pending = "";
  /** The last character already emitted, so a dash at the start of a chunk knows what's in front of it. */
  private last = "";

  push(delta: string): string {
    // Hold back trailing spaces and tabs (not newlines) and a trailing dash until the next
    // chunk, so a dash and the spaces around it are always replaced together.
    const raw = this.pending + delta;
    const tail = /[ \t]*(?:[—–][ \t]*)?$/.exec(raw)?.[0] ?? "";
    this.pending = tail;
    return this.emit(raw.slice(0, raw.length - tail.length));
  }

  flush(): string {
    const rest = this.pending;
    this.pending = "";
    return this.emit(rest);
  }

  /** Replaces with the last emitted character in front, then cuts it off again (`replaceDashes` keeps it in place). */
  private emit(text: string): string {
    if (!text) return "";
    const output = replaceDashes(this.last + text).slice(this.last.length);
    if (output) this.last = output.slice(-1);
    return output;
  }
}

export const removeEmDashes = (text: string) => replaceDashes(text);
