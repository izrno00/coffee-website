import { describe, expect, it } from "vitest";
import { emptyTurnLog, formatTurnLog, type TurnLog } from "./log";

describe("turn log", () => {
  it("writes the known fields only", () => {
    const entry = {
      ...emptyTurnLog(),
      mode: "ai",
      tools: ["show_products", "Free text from somewhere"],
      session: "3f9a4c1e8b2d4f6a",
      ip: "b71c0e2d9a8f7e6d",
      // Anything outside the type is dropped, even if a caller sneaks it in.
      text: "my email is visitor@example.com",
      cart: [{ slug: "x", quantity: 1 }],
    } as TurnLog;
    const line = JSON.parse(formatTurnLog(entry));
    expect(Object.keys(line)).toEqual([
      "evt",
      "mode",
      "fallback",
      "status",
      "iterations",
      "tools",
      "stopReason",
      "ttftMs",
      "totalMs",
      "usage",
      "costUsd",
      "limit",
      "errorClass",
      "store",
      "session",
      "ip",
    ]);
    expect(line.tools).toEqual(["show_products"]);
    expect(JSON.stringify(line)).not.toContain("example.com");
  });
});
