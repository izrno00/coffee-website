import { describe, expect, it } from "vitest";
import { buildHistory, newId } from "./client";
import type { ChatMessage } from "./state";
import { formatCountdown, formatWait } from "./time";

const u = (id: string, text: string): ChatMessage => ({ id, role: "user", text, createdAt: 0 });
const a = (id: string, status: "done" | "error" | "streaming", text: string, extra = {}): ChatMessage => ({
  id,
  role: "assistant",
  parts: text ? [{ type: "text", text }] : [],
  source: "ai",
  status,
  createdAt: 0,
  ...extra,
});

describe("buildHistory", () => {
  it("sends completed turns as text and drops failed or notice-only ones", () => {
    const history = buildHistory([
      u("1", "Hi"),
      a("2", "done", "Hello!"),
      u("3", "Rate me"),
      { ...(a("4", "done", "") as object), parts: [{ type: "notice", kind: "rate", text: "Slow down" }] } as ChatMessage,
      u("5", "Broken"),
      a("6", "error", "Half"),
    ]);
    expect(history).toEqual([
      { role: "user", text: "Hi" },
      { role: "assistant", text: "Hello!" },
    ]);
  });

  it("adds notes for the product cards shown", () => {
    const card = { slug: "tamale", name: "Tamale", origin: "Kenya", roast: "light" as const, price: 19, image: "/x", sizeGrams: 250 };
    const history = buildHistory([
      u("1", "Pick one"),
      a("2", "done", "", { parts: [{ type: "text", text: "This one" }, { type: "products", items: [card] }] }),
    ]);
    expect(history[1]).toEqual({ role: "assistant", text: "This one", notes: { products: ["tamale"] } });
  });
});

describe("time formats", () => {
  it("says waits in words", () => {
    expect(formatWait(40)).toBe("in 40 seconds");
    expect(formatWait(170)).toBe("in about 3 minutes");
    expect(formatWait(60)).toBe("in about a minute");
    expect(formatWait(3600)).toBe("in about an hour");
    expect(formatWait(86_400)).toBe("tomorrow");
  });

  it("counts down as m:ss", () => {
    expect(formatCountdown(40_000)).toBe("0:40");
    expect(formatCountdown(125_400)).toBe("2:06");
    expect(formatCountdown(-5)).toBe("0:00");
  });
});

describe("newId", () => {
  it("gives unique ids", () => {
    expect(newId()).not.toBe(newId());
  });
});
