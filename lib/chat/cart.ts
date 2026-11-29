// Mila's cart changes in the visitor's browser (C4, Tech.md 7.7). The server's
// `cart_add` event says what Mila asked to add; the streaming tab applies it
// once, the moment it arrives, and stores what really happened. Reloads, tab
// sync and re-renders only ever read that record, so nothing is added twice.
// Pure functions over a small cart interface, so they're unit tested in Node.

import type { CartAddItem } from "./protocol";

/** The cart operations Mila needs. The widget passes the real ones from `useCart()`. */
export type CartOps = {
  /** Bags of this coffee in the cart now (0 when it has no line). */
  quantityOf: (slug: string) => number;
  /** Adds bags (capped per line) without opening the cart panel. Returns how many were added. */
  add: (slug: string, quantity: number) => number;
  /** Sets a line to at least 1 bag. */
  set: (slug: string, quantity: number) => void;
  remove: (slug: string) => void;
};

/** One coffee from a cart change, as applied in this browser. */
export type AppliedCartItem = CartAddItem & {
  /** Bags in the cart just before the add. Undo never goes below this. */
  previous: number;
};

/**
 * Adds Mila's items to the cart. `quantity` becomes the number of bags really
 * added, which can be lower than the server's (another tab changed the cart),
 * even 0 when the line was already full. `capped` is true whenever fewer bags
 * were added than Mila asked for.
 */
export function applyCartAdd(items: readonly CartAddItem[], cart: CartOps): AppliedCartItem[] {
  return items.map((item) => {
    const previous = cart.quantityOf(item.slug);
    const added = cart.add(item.slug, item.quantity);
    return { ...item, previous, quantity: added, capped: item.capped || added < item.quantity };
  });
}

/**
 * Undo (owner, C4 Q2): takes away only the bags Mila added, never going
 * below what the line held before. Bags the visitor added by hand since stay.
 * A line the visitor already removed stays removed.
 */
export function undoCartAdd(items: readonly AppliedCartItem[], cart: CartOps) {
  for (const item of items) {
    if (item.quantity <= 0) continue;
    const current = cart.quantityOf(item.slug);
    if (current === 0) continue;
    const target = Math.max(item.previous, current - item.quantity);
    if (target === current) continue;
    if (target === 0) cart.remove(item.slug);
    else cart.set(item.slug, target);
  }
}

/** Items that really changed the cart: the ones the server is told about. */
export const addedItems = (items: readonly AppliedCartItem[]) => items.filter((item) => item.quantity > 0);
