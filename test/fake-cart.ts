// An in-memory cart for chat tests (C4).

import type { CartOps } from "@/lib/chat/cart";

const MAX = 10;

/** An in-memory cart with the real per-line cap, counting every add. */
export function fakeCart(initial: Record<string, number> = {}) {
  const lines = new Map(Object.entries(initial));
  const calls: { slug: string; quantity: number }[] = [];
  const ops: CartOps = {
    quantityOf: (slug) => lines.get(slug) ?? 0,
    add: (slug, quantity) => {
      calls.push({ slug, quantity });
      const current = lines.get(slug) ?? 0;
      const next = Math.min(current + quantity, MAX);
      lines.set(slug, next);
      return next - current;
    },
    set: (slug, quantity) => void lines.set(slug, Math.max(1, Math.min(quantity, MAX))),
    remove: (slug) => void lines.delete(slug),
  };
  return { ops, lines, calls };
}
