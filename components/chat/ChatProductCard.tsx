"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { Button } from "@/components/ui/Button";
import { BagPlusIcon, CheckIcon } from "@/components/ui/icons";
import { formatPrice, roastLabel } from "@/lib/business/format";
import { fill } from "@/lib/chat/copy";
import type { ProductCard } from "@/lib/chat/protocol";
import type { BotConfig } from "./types";

/** How long Add to cart shows its check (same as the shop card). */
const ADDED_MS = 1500;

type ChatProductCardProps = {
  product: ProductCard;
  copy: BotConfig["ui"]["product"];
  /** View was clicked: the chat remembers the link to focus it when the product modal closes. */
  onView: (link: HTMLAnchorElement, href: string) => void;
};

/**
 * A product card in Mila's message (UI-rules A10): thumbnail, name,
 * origin · roast and price, with Add to cart (one bag, the cart panel stays
 * closed) and View (opens the product modal over the page).
 */
export function ChatProductCard({ product, copy, onView }: ChatProductCardProps) {
  const { addToCart, items, maxQuantity } = useCart();
  const [added, setAdded] = useState(false);
  const nameId = useId();
  const href = `/shop/${product.slug}`;
  const inCart = items.find((item) => item.product.slug === product.slug)?.quantity ?? 0;
  const full = inCart >= maxQuantity;

  useEffect(() => {
    if (!added) return;
    const timer = window.setTimeout(() => setAdded(false), ADDED_MS);
    return () => window.clearTimeout(timer);
  }, [added]);

  const showAdded = added && !full;

  return (
    <article className="w-full rounded-card border border-border-subtle bg-surface p-3">
      <div className="flex gap-3">
        <div className="relative size-16 shrink-0 overflow-hidden rounded-sm bg-background">
          <Image
            src={product.image}
            alt={fill(copy.imageAlt, { name: product.name, size: `${product.sizeGrams} g` })}
            fill
            sizes="64px"
            className="object-contain p-1"
          />
        </div>
        <div className="min-w-0 flex-1">
          <h3 id={nameId} className="text-body font-semibold wrap-anywhere text-ink-warm">{product.name}</h3>
          <p className="text-small text-ink-warm-muted">
            {product.origin} · {roastLabel(product.roast)}
          </p>
          <p className="text-small font-medium tabular-nums text-ink-warm">{formatPrice(product.price)}</p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <Button
          size="sm"
          // Two cards both say "Add to cart": the coffee's name tells them apart for screen readers (C8).
          aria-describedby={nameId}
          aria-disabled={full || undefined}
          onClick={() => {
            if (full) return;
            if (addToCart(product.slug, 1, { openPanel: false, toast: false }) > 0) setAdded(true);
          }}
          className="aria-disabled:cursor-not-allowed aria-disabled:bg-surface-muted aria-disabled:text-ink-warm-muted aria-disabled:hover:bg-surface-muted"
        >
          {full ? (
            fill(copy.atLimit, { max: String(maxQuantity) })
          ) : showAdded ? (
            <>
              <CheckIcon className="size-4" />
              {copy.added}
            </>
          ) : (
            <>
              <BagPlusIcon className="size-4" />
              {copy.add}
            </>
          )}
        </Button>
        <Link
          href={href}
          scroll={false}
          aria-label={`${copy.view} ${product.name}`}
          onClick={(event) => onView(event.currentTarget, href)}
          className="inline-flex h-11 items-center rounded-full px-4 text-small font-bold text-ink-warm underline-offset-4 transition-colors duration-200 hover:bg-surface-muted hover:underline"
        >
          {copy.view}
        </Link>
      </div>
    </article>
  );
}
