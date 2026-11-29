import { describe, expect, it } from "vitest";
import { fakeCart } from "@/test/fake-cart";
import { addedItems, applyCartAdd, undoCartAdd } from "./cart";

const tamale = (quantity: number, capped = false) => ({ slug: "tamale", name: "Tamale", quantity, capped });

describe("applyCartAdd", () => {
  it("adds the bags and records the quantity before", () => {
    const cart = fakeCart({ oruro: 1 });
    const items = applyCartAdd([tamale(2)], cart.ops);
    expect(items).toEqual([{ ...tamale(2), previous: 0 }]);
    expect(cart.lines.get("tamale")).toBe(2);
    expect(cart.calls).toHaveLength(1);
  });

  it("stores what was really added when the line hits the cap", () => {
    const cart = fakeCart({ tamale: 8 });
    expect(applyCartAdd([tamale(2)], cart.ops)).toEqual([{ ...tamale(2), previous: 8 }]);
    const capped = fakeCart({ tamale: 9 });
    expect(applyCartAdd([tamale(2)], capped.ops)).toEqual([{ ...tamale(1, true), previous: 9 }]);
  });

  it("records 0 for a line that is already full, and it isn't sent as added", () => {
    const cart = fakeCart({ tamale: 10 });
    const items = applyCartAdd([tamale(2)], cart.ops);
    expect(items).toEqual([{ ...tamale(0, true), previous: 10 }]);
    expect(addedItems(items)).toEqual([]);
  });

  it("keeps the server's cap flag", () => {
    const cart = fakeCart();
    expect(applyCartAdd([tamale(10, true)], cart.ops)[0].capped).toBe(true);
  });
});

describe("undoCartAdd", () => {
  it("removes a line that was new", () => {
    const cart = fakeCart();
    const items = applyCartAdd([tamale(2)], cart.ops);
    undoCartAdd(items, cart.ops);
    expect(cart.lines.has("tamale")).toBe(false);
  });

  it("restores the earlier quantity of a line that existed", () => {
    const cart = fakeCart({ tamale: 3 });
    const items = applyCartAdd([tamale(2)], cart.ops);
    undoCartAdd(items, cart.ops);
    expect(cart.lines.get("tamale")).toBe(3);
  });

  it("keeps bags the visitor added by hand afterwards (owner, C4 Q2)", () => {
    const cart = fakeCart({ tamale: 1 });
    const items = applyCartAdd([tamale(2)], cart.ops); // 3
    cart.lines.set("tamale", 5); // visitor added 2 more
    undoCartAdd(items, cart.ops);
    expect(cart.lines.get("tamale")).toBe(3);
  });

  it("never goes below the earlier quantity, and leaves a removed line removed", () => {
    const cart = fakeCart({ tamale: 4 });
    const items = applyCartAdd([tamale(3)], cart.ops); // 7
    cart.lines.set("tamale", 5); // visitor took 2 off
    undoCartAdd(items, cart.ops);
    expect(cart.lines.get("tamale")).toBe(4);

    cart.lines.delete("tamale");
    undoCartAdd(items, cart.ops);
    expect(cart.lines.has("tamale")).toBe(false);
  });

  it("does nothing for an item that added 0", () => {
    const cart = fakeCart({ tamale: 10 });
    const items = applyCartAdd([tamale(1)], cart.ops);
    undoCartAdd(items, cart.ops);
    expect(cart.lines.get("tamale")).toBe(10);
  });
});
