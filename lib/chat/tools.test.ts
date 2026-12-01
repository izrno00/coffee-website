import { describe, expect, it } from "vitest";
import { resolveCart } from "./context";
import { runTool, type TurnState } from "./tools";

const state = (cart: { slug: string; quantity: number }[] = []): TurnState => ({ cart: resolveCart(cart) });

describe("show_products", () => {
  it("builds card data from the catalogue and dedupes", () => {
    const outcome = runTool("show_products", { slugs: ["tamale", "tamale", "oruro"] }, state());
    expect(outcome.isError).toBe(false);
    expect(outcome.content).toBe("Cards shown for: Tamale (tamale), Oruro (oruro).");
    expect(outcome.event).toEqual({
      type: "products",
      items: [
        { slug: "tamale", name: "Tamale", origin: "Kenya", roast: "light", price: 21, image: "/products/tamale.png", sizeGrams: 250 },
        expect.objectContaining({ slug: "oruro", name: "Oruro" }),
      ],
    });
  });

  it("rejects unknown slugs and too many cards", () => {
    const unknown = runTool("show_products", { slugs: ["espresso-machine"] }, state());
    expect(unknown.isError).toBe(true);
    expect(unknown.content).toContain("unknown slug");
    expect(unknown.event).toBeUndefined();
    expect(runTool("show_products", { slugs: ["tamale", "oruro", "1906", "ipanema"] }, state()).isError).toBe(true);
    expect(runTool("show_products", { slugs: [] }, state()).isError).toBe(true);
  });
});

describe("add_to_cart", () => {
  it("adds and reports the new subtotal", () => {
    const turn = state();
    const outcome = runTool("add_to_cart", { items: [{ slug: "tamale", quantity: 2 }] }, turn);
    expect(outcome.event).toEqual({ type: "cart_add", items: [{ slug: "tamale", name: "Tamale", quantity: 2, capped: false }] });
    expect(outcome.content).toContain("Added to the cart: 2 × Tamale.");
    expect(outcome.content).toContain("Subtotal $42.00, $3.00 away from free standard shipping.");
    expect(turn.cart[0].quantity).toBe(2);
  });

  it("caps against the context cart and the per-line limit", () => {
    const outcome = runTool("add_to_cart", { items: [{ slug: "tamale", quantity: 5 }] }, state([{ slug: "tamale", quantity: 8 }]));
    expect(outcome.event).toEqual({ type: "cart_add", items: [{ slug: "tamale", name: "Tamale", quantity: 2, capped: true }] });
    expect(outcome.content).toContain("asked for 5, added 2");
    expect(outcome.content).toContain("10 × Tamale");
  });

  it("adds nothing when the line is full", () => {
    const outcome = runTool("add_to_cart", { items: [{ slug: "tamale", quantity: 1 }] }, state([{ slug: "tamale", quantity: 10 }]));
    expect(outcome.event).toBeUndefined();
    expect(outcome.content).toContain("Nothing was added");
  });

  it("counts later calls in the same turn", () => {
    const turn = state();
    runTool("add_to_cart", { items: [{ slug: "oruro", quantity: 6 }] }, turn);
    const second = runTool("add_to_cart", { items: [{ slug: "oruro", quantity: 6 }] }, turn);
    expect(second.event).toEqual({ type: "cart_add", items: [{ slug: "oruro", name: "Oruro", quantity: 4, capped: true }] });
  });

  it("rejects unknown slugs and bad quantities", () => {
    expect(runTool("add_to_cart", { items: [{ slug: "nope", quantity: 1 }] }, state()).isError).toBe(true);
    expect(runTool("add_to_cart", { items: [{ slug: "tamale", quantity: 0 }] }, state()).isError).toBe(true);
    expect(runTool("add_to_cart", { items: [{ slug: "tamale", quantity: 1.5 }] }, state()).isError).toBe(true);
    expect(runTool("add_to_cart", { items: [] }, state()).isError).toBe(true);
  });
});

describe("get_shipping_quote", () => {
  it("quotes both methods with the region's estimate", () => {
    const outcome = runTool("get_shipping_quote", { country: "gb", method: "both" }, state());
    expect(outcome.isError).toBe(false);
    expect(outcome.content).toContain("Shipping to the United Kingdom:");
    expect(outcome.content).toContain("Standard: $6.95, 5 to 8 business days after dispatch. Free on orders of $45.00 or more.");
    expect(outcome.content).toContain("Express: $14.95, 2 to 4 business days after dispatch. Express is never free.");
    expect(outcome.content).toContain("ships within 48 hours of roasting");
  });

  it("makes standard free from the threshold, never express", () => {
    const below = runTool("get_shipping_quote", { country: "US", method: "both" }, state([{ slug: "tamale", quantity: 2 }]));
    expect(below.content).toContain("this cart ($42.00) is $3.00 away");
    const at = runTool("get_shipping_quote", { country: "US", method: "both" }, state([{ slug: "tamale", quantity: 3 }]));
    expect(at.content).toContain("Standard: free for this cart");
    expect(at.content).toContain("Express: $14.95");
    expect(at.content).toContain("never free");
  });

  it("uses EU rates for other EU countries and maps UK to GB", () => {
    const germany = runTool("get_shipping_quote", { country: "DE", method: "standard" }, state());
    expect(germany.content).toContain("Shipping to Germany (EU rates and times):");
    expect(germany.content).toContain("6 to 8 business days");
    expect(germany.content).not.toContain("Express");
    expect(runTool("get_shipping_quote", { country: "UK", method: "express" }, state()).content).toContain("United Kingdom");
  });

  it("says when we don't ship to a country", () => {
    const outcome = runTool("get_shipping_quote", { country: "AU", method: "both" }, state());
    expect(outcome.isError).toBe(false);
    expect(outcome.content).toBe("We don't ship to Australia (AU). We ship only to the US, Canada, the UK and the 27 EU countries.");
  });

  it("rejects country names instead of codes", () => {
    expect(runTool("get_shipping_quote", { country: "Germany", method: "both" }, state()).isError).toBe(true);
  });
});

describe("prepare_lead", () => {
  const lead = {
    type: "wholesale",
    name: "Jane Doe",
    email: "jane@cafe.example",
    company: "Bean There Café",
    message: "We'd like to serve your coffee at our café.",
    summary: "Café owner asking about wholesale.",
  };

  it("emits a lead draft with the type label", () => {
    const outcome = runTool("prepare_lead", lead, state());
    expect(outcome.isError).toBe(false);
    expect(outcome.content).toBe("Confirmation card shown. The visitor will press Send or Edit. Don't say it was sent.");
    expect(outcome.event).toEqual({ type: "lead_draft", mode: "confirm", lead: { ...lead, typeLabel: "Wholesale" } });
  });

  it("rejects an invalid email, an empty name or message and unknown types", () => {
    const badEmail = runTool("prepare_lead", { ...lead, email: "jane at cafe" }, state());
    expect(badEmail.isError).toBe(true);
    expect(badEmail.content).toContain("not a valid email");
    expect(badEmail.event).toBeUndefined();
    expect(runTool("prepare_lead", { ...lead, name: " " }, state()).content).toContain("name is missing");
    expect(runTool("prepare_lead", { ...lead, message: "" }, state()).content).toContain("message is missing");
    expect(runTool("prepare_lead", { ...lead, type: "refund" }, state()).isError).toBe(true);
  });

  it("turns an empty company into null", () => {
    const outcome = runTool("prepare_lead", { ...lead, company: "" }, state());
    expect(outcome.event).toMatchObject({ lead: { company: null } });
  });
});

it("returns an error for unknown tools", () => {
  expect(runTool("place_order", {}, state())).toMatchObject({ isError: true });
});
