"use client";

import { useEffect, useState, type RefObject } from "react";
import { BagIcon } from "@/components/ui/icons";
import { cartLabel, CartCountBadge } from "./CartCountBadge";
import { useCart } from "./CartProvider";

/**
 * Cart button fixed to the top-right corner (owner, 2026-11-29). It fades in
 * while the cart has items and the site header is scrolled out of view, and
 * fades out when the header (with its own cart button) is back. The focus ring
 * sits inside the circle, so it shows over both light and dark sections.
 */
export function FloatingCartButton({ headerRef }: { headerRef: RefObject<HTMLElement | null> }) {
  const { count, openCart } = useCart();
  const [headerVisible, setHeaderVisible] = useState(true);

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const observer = new IntersectionObserver((entries) => {
      setHeaderVisible(entries[entries.length - 1].isIntersecting);
    });
    observer.observe(header);
    return () => observer.disconnect();
  }, [headerRef]);

  const shown = count > 0 && !headerVisible;

  return (
    <button
      type="button"
      data-theme="inverse"
      aria-label={cartLabel(count)}
      onClick={openCart}
      inert={!shown}
      className={`group fixed top-4 right-4 z-30 grid size-14 place-items-center rounded-full border border-divider-inverse bg-inverse text-on-inverse shadow-raised transition-[opacity,translate,scale,visibility] duration-200 focus-visible:-outline-offset-4 sm:top-6 sm:right-6 ${
        shown ? "visible ease-out" : "invisible -translate-y-2 scale-75 opacity-0 ease-in"
      }`}
    >
      {/* Hover: the same milk overlay as other buttons on dark surfaces. */}
      <span className="absolute inset-0 rounded-full transition-colors duration-200 group-hover:bg-inverse-raised" />
      <BagIcon className="relative size-6" />
      <CartCountBadge count={count} />
    </button>
  );
}
