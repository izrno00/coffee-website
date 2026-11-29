"use client";

import { BagIcon } from "@/components/ui/icons";
import { cartLabel, CartCountBadge } from "./CartCountBadge";
import { useCart } from "./CartProvider";

/** Header cart button with the count badge. */
export function CartButton({ light }: { light: boolean }) {
  const { count, openCart } = useCart();

  return (
    <button
      type="button"
      aria-label={cartLabel(count)}
      onClick={openCart}
      className={`relative grid size-11 shrink-0 place-items-center rounded-full transition-colors duration-200 ${
        light
          ? "bg-surface-muted hover:bg-surface-muted-hover"
          : "bg-inverse-raised hover:bg-inverse-raised-hover"
      }`}
    >
      <BagIcon />
      <CartCountBadge count={count} />
    </button>
  );
}
