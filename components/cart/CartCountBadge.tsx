/** Accessible name of a cart button. */
export function cartLabel(count: number) {
  return count === 0 ? "Cart, empty" : `Cart, ${count} ${count === 1 ? "item" : "items"}`;
}

/**
 * Count badge on the cart buttons. Caramel with an espresso number (owner,
 * 2026-11-29: white on caramel is 2.1:1, espresso is 6.7:1). It pops each time
 * the count changes. Decorative: the button's label carries the count.
 */
export function CartCountBadge({ count }: { count: number }) {
  if (count === 0) return null;

  return (
    <span
      key={count}
      aria-hidden="true"
      className="absolute -top-1 -right-1 grid h-5 min-w-5 animate-bump place-items-center rounded-full bg-highlight px-1 text-eyebrow font-bold text-inverse tabular-nums"
    >
      {count}
    </span>
  );
}
