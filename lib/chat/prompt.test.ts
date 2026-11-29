import { afterEach, describe, expect, it, vi } from "vitest";
import { getProducts } from "@/lib/business/products";
import { getTools } from "./tools";
import { buildSystemPrompt, renderSystemPrompt } from "./prompt";

afterEach(() => {
  vi.useRealTimers();
});

describe("system prompt", () => {
  it("is byte-identical across builds, at different times", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T08:00:00Z"));
    const first = renderSystemPrompt();
    vi.setSystemTime(new Date("2031-07-15T23:59:00Z"));
    const second = renderSystemPrompt();
    expect(second).toBe(first);
    expect(buildSystemPrompt()).toBe(buildSystemPrompt());
  });

  it("contains no date, time or id", () => {
    const prompt = buildSystemPrompt();
    expect(prompt).not.toMatch(/\b\d{4}-\d{2}-\d{2}\b/); // ISO dates
    expect(prompt).not.toMatch(/\b\d{1,2}:\d{2}(:\d{2})?\s?(am|pm)\b|\b\d{2}:\d{2}:\d{2}\b|\bUTC\b|\bGMT\b/i); // clock times (not ratios like 1:15)
    expect(prompt).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/); // uuids
    const today = new Date().toISOString().slice(0, 10);
    expect(prompt).not.toContain(today);
  });

  it("has no em dashes (owner rule)", () => {
    expect(buildSystemPrompt()).not.toContain("—");
  });

  it("has the sections in order and every product", () => {
    const prompt = buildSystemPrompt();
    const headings = [
      "# Who you are",
      "# Rules",
      "# Language",
      "# Website context",
      "# Tools",
      "# Website notes",
      "# Follow-up suggestions",
      "# Catalogue",
      "# Store knowledge",
    ];
    const positions = headings.map((heading) => prompt.indexOf(`\n${heading}\n`) + 1 || prompt.indexOf(heading));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    for (const product of getProducts()) expect(prompt).toContain(`(slug: ${product.slug})`);
    expect(prompt).toContain("<followups>");
  });
});

describe("tool definitions", () => {
  it("are stable, strict and in a fixed order", () => {
    const tools = getTools();
    expect(tools.map((tool) => tool.name)).toEqual(["show_products", "add_to_cart", "get_shipping_quote", "prepare_lead"]);
    expect(JSON.stringify(getTools())).toBe(JSON.stringify(tools));
    for (const tool of tools) {
      expect(tool.strict).toBe(true);
      const schema = tool.input_schema as { additionalProperties?: boolean; required?: string[]; properties?: object };
      expect(schema.additionalProperties).toBe(false);
      expect(schema.required).toEqual(Object.keys(schema.properties ?? {}));
      expect(tool.description).not.toContain("—");
    }
  });
});
