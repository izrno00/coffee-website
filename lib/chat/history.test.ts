import { describe, expect, it } from "vitest";
import type { ChatRequestMessage } from "./protocol";
import { buildMessages, renderNotes, trimHistory } from "./history";

const CONTEXT = "Page: home page. Cart: empty.";

describe("buildMessages", () => {
  it("appends the context as a system message after the latest visitor message", () => {
    const result = buildMessages([{ role: "user", text: "Hi there " }], CONTEXT, 40);
    expect(result).toEqual([
      { role: "user", content: "Hi there" },
      { role: "system", content: `Website context: ${CONTEXT}` },
    ]);
  });

  it("drops leading assistant items such as the welcome", () => {
    const messages: ChatRequestMessage[] = [
      { role: "assistant", text: "Welcome!" },
      { role: "user", text: "hello" },
    ];
    expect(buildMessages(messages, CONTEXT, 40)[0]).toEqual({ role: "user", content: "hello" });
  });

  it("merges neighbors with the same role and skips empty ones", () => {
    const messages: ChatRequestMessage[] = [
      { role: "user", text: "one" },
      { role: "user", text: "two" },
      { role: "assistant", text: "   " },
      { role: "assistant", text: "answer" },
      { role: "user", text: "three" },
    ];
    expect(buildMessages(messages, CONTEXT, 40)).toEqual([
      { role: "user", content: "one\n\ntwo" },
      { role: "assistant", content: "answer" },
      { role: "user", content: "three" },
      { role: "system", content: `Website context: ${CONTEXT}` },
    ]);
  });

  it("renders notes as website notes at the end of the assistant text", () => {
    const messages: ChatRequestMessage[] = [
      { role: "user", text: "fruity coffee?" },
      { role: "assistant", text: "Try these.", notes: { products: ["tamale", "guji-morning", "ghost"] } },
      { role: "user", text: "add 2 tamale" },
      { role: "assistant", text: "", notes: { cartAdded: [{ slug: "tamale", quantity: 2 }], cartUndone: true } },
      { role: "user", text: "ok" },
    ];
    const result = buildMessages(messages, CONTEXT, 40);
    expect(result[1]).toEqual({
      role: "assistant",
      content: "Try these.\n\n[Website note: showed product cards for Tamale (tamale), Guji Morning (guji-morning)]",
    });
    expect(result[3]).toEqual({
      role: "assistant",
      content:
        "[Website note: added to the visitor's cart: 2 × Tamale (tamale)]\n\n[Website note: the visitor pressed Undo, so that cart addition was removed again]",
    });
  });

  it("never contains thinking or tool blocks from earlier turns", () => {
    const result = buildMessages(
      [
        { role: "user", text: "a" },
        { role: "assistant", text: "b", notes: { lead: "sent" } },
        { role: "user", text: "c" },
      ],
      CONTEXT,
      40,
    );
    for (const message of result) expect(typeof message.content).toBe("string");
  });

  it("keeps only the last historyLimit items, starting with a visitor message", () => {
    const messages: ChatRequestMessage[] = Array.from({ length: 9 }, (_, index) =>
      index % 2 === 0 ? { role: "user", text: `u${index}` } : { role: "assistant", text: `a${index}` },
    );
    // The last 4 items start with an assistant item, which is dropped.
    expect(trimHistory(messages, 4).map((message) => message.text)).toEqual(["u6", "a7", "u8"]);
  });
});

describe("renderNotes", () => {
  it("covers every lead state", () => {
    expect(renderNotes({ lead: "shown" })[0]).toContain("hasn't sent it yet");
    expect(renderNotes({ lead: "edited" })[0]).toContain("nothing was sent");
    expect(renderNotes({ lead: "sent" })[0]).toContain("was sent to the team");
    expect(renderNotes({ lead: "failed" })[0]).toContain("failed");
    expect(renderNotes(undefined)).toEqual([]);
  });
});
