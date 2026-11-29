import { describe, expect, it } from "vitest";
import { DashFilter, removeEmDashes } from "./dashes";

function run(chunks: string[]) {
  const filter = new DashFilter();
  return chunks.map((chunk) => filter.push(chunk)).join("") + filter.flush();
}

describe("removeEmDashes", () => {
  it("turns em dashes into commas", () => {
    expect(removeEmDashes("Light roast — fruity and bright")).toBe("Light roast, fruity and bright");
    expect(removeEmDashes("fruity—bright")).toBe("fruity, bright");
    expect(removeEmDashes("Wait, — really")).toBe("Wait, really");
  });

  it("removes a dash at the start of a line", () => {
    expect(removeEmDashes("— Tip one\nSecond\n— Tip two")).toBe("Tip one\nSecond\nTip two");
  });

  it("handles a spaced en dash but leaves ranges alone", () => {
    expect(removeEmDashes("Bright – and sweet")).toBe("Bright, and sweet");
    expect(removeEmDashes("3–5 business days")).toBe("3–5 business days");
  });
});

describe("DashFilter (streaming)", () => {
  const text = "Our Tamale — bright and juicy — is great black.";
  const expected = "Our Tamale, bright and juicy, is great black.";

  it("gives the same result for any split", () => {
    for (let index = 0; index <= text.length; index++) {
      expect(run([text.slice(0, index), text.slice(index)])).toBe(expected);
    }
    expect(run([...text])).toBe(expected);
  });

  it("keeps ordinary text and spacing", () => {
    expect(run(["Hello ", "world, ", "no dashes here.\n\n", "Next."])).toBe("Hello world, no dashes here.\n\nNext.");
  });
});
