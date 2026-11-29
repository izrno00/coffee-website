"use client";

import { BagIcon } from "@/components/ui/icons";
import { useCart } from "./CartProvider";

/**
 * Header cart button. The count badge is caramel with an espresso number
 * (owner, 2026-11-29: white on caramel is 2.1:1, espresso is 6.7:1) and pops
 * each time the count changes.
 */
export function CartButton({ light }: { light: boolean }) {
  const { count, openCart } = useCart();
  const label = count === 0 ? "Cart, empty" : `Cart, ${count} ${count === 1 ? "item" : "items"}`;

  return (
    <button
      type="button"
      aria-label={label}
      onClick={openCart}
      className={`relative grid size-11 shrink-0 place-items-center rounded-full transition-colors duration-200 ${
        light
          ? "bg-surface-muted hover:bg-surface-muted-hover"
          : "bg-inverse-raised hover:bg-inverse-raised-hover"
      }`}
    >
      <BagIcon />
      {count > 0 && (
        <span
          key={count}
          aria-hidden="true"
          className="absolute -top-1 -right-1 grid h-5 min-w-5 animate-bump place-items-center rounded-full bg-highlight px-1 text-eyebrow font-bold text-inverse tabular-nums"
        >
          {count}
        </span>
      )}
    </button>
  );
}
