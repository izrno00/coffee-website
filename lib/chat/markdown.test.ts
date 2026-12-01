import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "./markdown";
import { markdownToPlain, parseMarkdown, safeHref } from "./markdown-parse";

const html = (text: string, streaming = false) => renderToStaticMarkup(createElement(Markdown, { text, streaming }));

describe("parseMarkdown", () => {
  it("splits paragraphs on blank lines and keeps single line breaks", () => {
    expect(parseMarkdown("One\ntwo\n\nThree")).toEqual([
      { type: "p", children: [{ type: "text", text: "One" }, { type: "br" }, { type: "text", text: "two" }] },
      { type: "p", children: [{ type: "text", text: "Three" }] },
    ]);
  });

  it("reads bullet and numbered lists", () => {
    const blocks = parseMarkdown("- a\n* b\n\n3. c\n4) d");
    expect(blocks.map((b) => b.type)).toEqual(["ul", "ol"]);
    expect(blocks[1]).toMatchObject({ type: "ol", start: 3 });
  });

  it("reads bold and italic, but not underscores inside words", () => {
    expect(html("**bold** and *it* and __b2__ and _i2_")).toBe(
      "<div class=\"space-y-2\"><p><strong>bold</strong> and <em>it</em> and <strong>b2</strong> and <em>i2</em></p></div>",
    );
    expect(html("cold_brew_ratio")).toContain("cold_brew_ratio");
  });
});

describe("Markdown rendering", () => {
  it("renders internal links as plain links without HashLink handling", () => {
    const out = html("See [Tamale](/shop/tamale).");
    expect(out).toMatch(/<a [^>]*href="\/shop\/tamale"[^>]*>Tamale<\/a>/);
    expect(out).not.toContain("target=");
  });

  it("opens https links in a new tab with noopener", () => {
    const out = html("[Docs](https://example.com/x)");
    expect(out).toContain('href="https://example.com/x"');
    expect(out).toContain('target="_blank"');
    expect(out).toContain('rel="noopener noreferrer"');
  });

  it("autolinks bare https URLs and trims trailing punctuation", () => {
    expect(html("Go to https://example.com/a.")).toMatch(/<a href="https:\/\/example\.com\/a"[^>]*>https:\/\/example\.com\/a<\/a>\./);
  });

  it("never renders raw HTML", () => {
    const out = html('<img src=x onerror="alert(1)"><script>alert(1)</script>');
    expect(out).not.toContain("<img");
    expect(out).not.toContain("<script");
    expect(out).toContain("&lt;script&gt;");
  });

  it("shows unsafe links as plain text", () => {
    for (const url of ["javascript:alert(1)", "http://example.com", "data:text/html,x", "//evil.com", "/\\evil.com"]) {
      const out = html(`[click](${url})`);
      expect(out).not.toContain("<a");
      expect(out).toContain("click");
    }
  });

  it("turns headings into a bold line and images into their alt text", () => {
    expect(html("# Title")).toBe('<div class="space-y-2"><p><strong>Title</strong></p></div>');
    const out = html("![a bag](https://example.com/x.png)");
    expect(out).not.toContain("<img");
    expect(out).toContain("a bag");
  });

  it("styles an unclosed ** to the end while streaming, and shows it literally when done", () => {
    expect(html("Try **Tama", true)).toContain("<strong>Tama</strong>");
    expect(html("2 ** 3")).toContain("2 ** 3");
  });
});

describe("safeHref", () => {
  it("accepts internal paths and https only", () => {
    expect(safeHref("/shop/tamale")).toEqual({ href: "/shop/tamale", external: false });
    expect(safeHref("https://example.com")).toEqual({ href: "https://example.com/", external: true });
    expect(safeHref("HTTPS://EXAMPLE.com")?.external).toBe(true);
    expect(safeHref("mailto:a@b.c")).toBeNull();
    expect(safeHref("//evil.com")).toBeNull();
  });
});

describe("markdownToPlain (live region, C8)", () => {
  it("reads the words, not the Markdown", () => {
    expect(markdownToPlain("Try **Tamale**, it's *bright*. See [Shipping & returns](/shipping).")).toBe(
      "Try Tamale, it's bright. See Shipping & returns.",
    );
  });

  it("turns list items into sentences and keeps paragraphs apart", () => {
    expect(markdownToPlain("Two steps:\n\n1. Grind medium-coarse\n2. Steep for _four_ minutes!\n\n- [Oruro](/shop/oruro)")).toBe(
      "Two steps: Grind medium-coarse. Steep for four minutes! Oruro.",
    );
  });

  it("is empty for an empty reply", () => {
    expect(markdownToPlain("  \n ")).toBe("");
  });
});
