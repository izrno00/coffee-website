import { describe, expect, it } from "vitest";
import { FollowupSplitter, parseSuggestions } from "./followups";

/** Feeds `chunks` through a splitter and returns the visible text and the suggestions. */
function run(chunks: string[]) {
  const splitter = new FollowupSplitter();
  const text = chunks.map((chunk) => splitter.push(chunk)).join("");
  return { text, suggestions: splitter.finish() };
}

/** Every way of cutting `text` into two chunks. */
const allSplits = (text: string) =>
  Array.from({ length: text.length + 1 }, (_, index) => [text.slice(0, index), text.slice(index)]);

describe("FollowupSplitter", () => {
  const reply = "Try a 1:15 ratio for your V60.\n\n<followups>What grind size? | Is Tamale good for V60? | How long to brew?</followups>";
  const expected = {
    text: "Try a 1:15 ratio for your V60.",
    suggestions: ["What grind size?", "Is Tamale good for V60?", "How long to brew?"],
  };

  it("removes the tag and returns the questions", () => {
    expect(run([reply])).toEqual(expected);
  });

  it("works wherever the tag is split across chunks", () => {
    for (const chunks of allSplits(reply)) expect(run(chunks)).toEqual(expected);
  });

  it("works one character at a time", () => {
    expect(run([...reply])).toEqual(expected);
  });

  it("never lets any part of the tag through", () => {
    for (const chunks of allSplits(reply)) {
      const { text } = run(chunks);
      expect(text).not.toContain("<");
      expect(text).not.toContain("followups");
    }
  });

  it("passes text through without the tag, holding only trailing whitespace", () => {
    const splitter = new FollowupSplitter();
    expect(splitter.push("Hello ")).toBe("Hello");
    expect(splitter.push("there.")).toBe(" there.");
    expect(splitter.push("\n\nMore <b>")).toBe("\n\nMore <b>");
    expect(splitter.finish()).toBeNull();
  });

  it("handles a reply without a tag", () => {
    expect(run(["No tag ", "here."])).toEqual({ text: "No tag here.", suggestions: null });
  });

  it("drops a malformed or unclosed tag silently", () => {
    expect(run(["Done.\n<followups>one | two"])).toEqual({ text: "Done.", suggestions: null });
    expect(run(["Done.\n<followups></followups>"])).toEqual({ text: "Done.", suggestions: null });
    expect(run(["Done.\n<follow"])).toEqual({ text: "Done.", suggestions: null });
  });

  it("keeps text after the closing tag and uses the last tag", () => {
    expect(run(["A <followups>x | y</followups> B <followups>p | q</followups>"])).toEqual({
      text: "A B",
      suggestions: ["p", "q"],
    });
  });

  it("keeps a lone < that isn't the tag", () => {
    expect(run(["2 < 3 and 4 <5"])).toEqual({ text: "2 < 3 and 4 <5", suggestions: null });
  });
});

describe("parseSuggestions", () => {
  it("trims, drops empty and long items and keeps at most 3", () => {
    expect(parseSuggestions(` "a" | | b |${"x".repeat(61)}| c | d `)).toEqual(["a", "b", "c"]);
  });
});
