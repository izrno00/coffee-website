/**
 * The small Markdown subset Mila writes (UI-rules A10): paragraphs, line
 * breaks, bullet and numbered lists, bold, italic and links. Everything else
 * stays plain text: headings lose their "#", images show their alt text, and
 * HTML is never interpreted (React escapes it). Pure, so it's unit tested;
 * `markdown.tsx` renders the result.
 */

export type Inline =
  | { type: "text"; text: string }
  | { type: "strong"; children: Inline[] }
  | { type: "em"; children: Inline[] }
  | { type: "link"; href: string; external: boolean; children: Inline[] }
  | { type: "br" };

export type Block =
  | { type: "p"; children: Inline[] }
  | { type: "ul"; items: Inline[][] }
  | { type: "ol"; start: number; items: Inline[][] };

type Options = {
  /** The text is still streaming: an unclosed `**` or `*` styles up to the end instead of showing. */
  streaming?: boolean;
};

/**
 * Internal paths (`/shop/tamale`) and `https:` URLs only. Anything else
 * (`javascript:`, `http:`, `data:`, protocol-relative `//host`) gives `null`,
 * and the label is shown as plain text.
 */
export function safeHref(raw: string): { href: string; external: boolean } | null {
  const url = raw.trim();
  if (/^\/(?![/\\])[^\s\\]*$/.test(url)) return { href: url, external: false };
  if (!/^https:\/\//i.test(url)) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" ? { href: parsed.href, external: true } : null;
  } catch {
    return null;
  }
}

const isWordChar = (ch: string | undefined) => !!ch && /[\p{L}\p{N}]/u.test(ch);

/** Finds `[label](url)` starting at `start` (the "["). Returns the parts and the index after ")". */
function matchLink(src: string, start: number) {
  const close = src.indexOf("](", start + 1);
  if (close === -1) return null;
  const label = src.slice(start + 1, close);
  if (label.includes("[") || label.includes("\n")) return null;
  const end = src.indexOf(")", close + 2);
  if (end === -1) return null;
  const url = src.slice(close + 2, end);
  if (/\s/.test(url.trim())) return null;
  return { label, url, next: end + 1 };
}

function parseInline(src: string, options: Options): Inline[] {
  const out: Inline[] = [];
  let text = "";
  const flush = () => {
    if (text) out.push({ type: "text", text });
    text = "";
  };

  let i = 0;
  while (i < src.length) {
    const ch = src[i];

    // Images: alt text only.
    if (ch === "!" && src[i + 1] === "[") {
      const link = matchLink(src, i + 1);
      if (link) {
        text += link.label;
        i = link.next;
        continue;
      }
    }

    if (ch === "[") {
      const link = matchLink(src, i);
      if (link) {
        const safe = safeHref(link.url);
        flush();
        const children = parseInline(link.label, options);
        if (safe) out.push({ type: "link", ...safe, children });
        else out.push(...children);
        i = link.next;
        continue;
      }
    }

    // Bare https URLs.
    if (ch === "h" && src.startsWith("https://", i) && !isWordChar(src[i - 1])) {
      const match = /^https:\/\/[^\s<>()[\]]+/.exec(src.slice(i));
      if (match) {
        const url = match[0].replace(/[.,;:!?'"]+$/, "");
        const safe = safeHref(url);
        if (safe) {
          flush();
          out.push({ type: "link", ...safe, children: [{ type: "text", text: url }] });
          i += url.length;
          continue;
        }
      }
    }

    // Bold: ** or __
    if ((ch === "*" || ch === "_") && src[i + 1] === ch) {
      const marker = ch + ch;
      const opensWord = !/\s/.test(src[i + 2] ?? " ") && (ch === "*" || !isWordChar(src[i - 1]));
      if (opensWord) {
        const close = src.indexOf(marker, i + 2);
        if (close > i + 2) {
          flush();
          out.push({ type: "strong", children: parseInline(src.slice(i + 2, close), options) });
          i = close + 2;
          continue;
        }
        if (options.streaming && close === -1) {
          flush();
          out.push({ type: "strong", children: parseInline(src.slice(i + 2), options) });
          i = src.length;
          continue;
        }
      }
    }

    // Italic: * or _ (an underscore inside a word, like snake_case, stays text).
    if ((ch === "*" || ch === "_") && src[i + 1] !== ch) {
      const opensWord = !/\s/.test(src[i + 1] ?? " ") && (ch === "*" || !isWordChar(src[i - 1]));
      if (opensWord) {
        let close = src.indexOf(ch, i + 1);
        // Skip a closing marker that is really the start of a double marker.
        while (close !== -1 && src[close + 1] === ch) close = src.indexOf(ch, close + 2);
        const closesWord = close !== -1 && (ch === "*" || !isWordChar(src[close + 1]));
        if (close > i + 1 && closesWord) {
          flush();
          out.push({ type: "em", children: parseInline(src.slice(i + 1, close), options) });
          i = close + 1;
          continue;
        }
        if (options.streaming && close === -1) {
          flush();
          out.push({ type: "em", children: parseInline(src.slice(i + 1), options) });
          i = src.length;
          continue;
        }
      }
    }

    text += ch;
    i += 1;
  }
  flush();
  return out;
}

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*(\d{1,3})[.)]\s+(.*)$/;
const HEADING = /^\s*#{1,6}\s+(.*)$/;

export function parseMarkdown(src: string, options: Options = {}): Block[] {
  const blocks: Block[] = [];
  let paragraph: Inline[] | null = null;
  let list = null as Extract<Block, { type: "ul" | "ol" }> | null;

  for (const line of src.replace(/\r\n?/g, "\n").split("\n")) {
    if (!line.trim()) {
      paragraph = null;
      list = null;
      continue;
    }

    const bullet = BULLET.exec(line);
    const numbered = bullet ? null : NUMBERED.exec(line);
    if (bullet || numbered) {
      const type = bullet ? "ul" : "ol";
      const content = parseInline((bullet ?? numbered)![bullet ? 1 : 2], options);
      paragraph = null;
      if (list?.type !== type) {
        list = type === "ul" ? { type: "ul", items: [] } : { type: "ol", start: Number(numbered![1]), items: [] };
        blocks.push(list);
      }
      list.items.push(content);
      continue;
    }

    const heading = HEADING.exec(line);
    const content = parseInline(heading ? heading[1] : line, options);
    list = null;
    if (heading) {
      // No headings in bubbles: a bold line of its own instead.
      blocks.push({ type: "p", children: [{ type: "strong", children: content }] });
      paragraph = null;
      continue;
    }
    if (paragraph) {
      paragraph.push({ type: "br" }, ...content);
    } else {
      paragraph = [...content];
      blocks.push({ type: "p", children: paragraph });
    }
  }
  return blocks;
}

const inlineText = (nodes: Inline[]): string =>
  nodes.map((node) => (node.type === "text" ? node.text : node.type === "br" ? " " : inlineText(node.children))).join("");

/** A list item read on its own: ends with a full stop unless it already has punctuation. */
const asSentence = (text: string) => (/[.!?:…]$/.test(text) ? text : `${text}.`);

/**
 * The reply as plain text, for the screen reader live region (C8): the words a
 * sighted visitor sees, without `**`, link targets or list markers.
 */
export function markdownToPlain(src: string): string {
  return parseMarkdown(src)
    .flatMap((block) =>
      block.type === "p"
        ? [inlineText(block.children)]
        : block.items.map((item) => asSentence(inlineText(item).trim())),
    )
    .map((text) => text.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" ");
}
