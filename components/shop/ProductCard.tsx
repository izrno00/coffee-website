"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { BagPlusIcon, CheckIcon } from "@/components/ui/icons";
import type { CountryOutline as Outline } from "@/lib/geo/country-outline";
import { CountryOutline } from "./CountryOutline";

export type ProductCardData = {
  slug: string;
  name: string;
  origin: string;
  image: string;
  isNew: boolean;
  /** "Medium roast" */
  roast: string;
  /** "Medium roast · 250 g" */
  roastAndSize: string;
  summary: string;
  notes: string[];
  /** "French press, Pour-over, Moka pot" */
  brewMethods: string;
  /** "$17.00" */
  price: string;
  size: string;
  outline: Outline;
};

/** How long the add button shows its check after adding. */
const ADDED_MS = 1500;

/**
 * Shop card (owner, 2026-11-29). The key buying info sits under the photo;
 * hovering (or focusing) the card lays an espresso panel over the photo with
 * the roast, summary, flavor notes and brew methods. On touch, the first tap
 * shows that panel and the second opens the product. The green circle adds
 * one bag to the cart without opening it.
 *
 * Focus only shows the panel for keyboard users, and pointer clicks drop
 * focus, so a card never stays highlighted after a click or after a dialog
 * closes.
 */
export function ProductCard({
  product,
  eager = false,
}: {
  product: ProductCardData;
  /** First row: the photo is likely the LCP image, so load it right away. */
  eager?: boolean;
}) {
  const { addToCart } = useCart();
  const ref = useRef<HTMLElement>(null);
  const pointerType = useRef("mouse");
  const [active, setActive] = useState(false); // touch only; mouse uses :hover
  const [added, setAdded] = useState(false);
  const titleId = `product-${product.slug}`;

  // Touch: tapping anywhere else hides the panel again.
  useEffect(() => {
    if (!active) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setActive(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [active]);

  useEffect(() => {
    if (!added) return;
    const timer = window.setTimeout(() => setAdded(false), ADDED_MS);
    return () => window.clearTimeout(timer);
  }, [added]);

  return (
    <article
      ref={ref}
      aria-labelledby={titleId}
      data-active={active || undefined}
      onPointerDown={(event) => {
        pointerType.current = event.pointerType;
      }}
      onKeyDown={() => {
        pointerType.current = "keyboard";
      }}
      className="group relative"
    >
      <div className="relative aspect-3/4 overflow-hidden rounded-card bg-surface">
        <div className="absolute inset-x-6 inset-y-12">
          <Image
            src={product.image}
            alt={`${product.name}, 250 g bag`}
            fill
            loading={eager ? "eager" : undefined}
            sizes="(min-width: 1024px) 312px, (min-width: 640px) 42vw, 88vw"
            className="object-contain"
          />
        </div>

        {/* Details panel: espresso over the photo (owner screenshot). */}
        <div
          data-theme="inverse"
          className="absolute inset-0 flex flex-col justify-end bg-inverse/90 p-6 text-on-inverse opacity-0 transition-opacity duration-250 ease-out group-has-focus-visible:opacity-100 group-hover:opacity-100 group-data-active:opacity-100 sm:p-8"
        >
          <p className="text-eyebrow font-medium uppercase text-on-inverse-muted">
            {product.roastAndSize}
          </p>
          <p className="mt-2 text-body font-medium">{product.summary}</p>

          <p className="mt-5 text-small font-semibold">Flavor notes</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {product.notes.map((note) => (
              <li key={note} className="rounded-full bg-inverse-raised px-3 py-1 text-small">
                {note}
              </li>
            ))}
          </ul>

          <p className="mt-5 text-small font-semibold">Best brewed with</p>
          <p className="mt-1 text-small text-on-inverse-muted">{product.brewMethods}</p>
        </div>

        {product.isNew && (
          <span className="pointer-events-none absolute top-4 left-4 z-20 rounded-full bg-highlight px-3 py-1 text-eyebrow font-semibold uppercase text-inverse">
            New
          </span>
        )}
      </div>

      <div className="mt-5 flex items-center gap-4">
        <CountryOutline outline={product.outline} className="size-14" />
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-h4-compact font-semibold sm:text-h4">
            {/* Stretched link: the whole card opens the product. */}
            <Link
              href={`/shop/${product.slug}`}
              scroll={false}
              onClick={(event) => {
                if (pointerType.current !== "mouse" && pointerType.current !== "keyboard" && !active) {
                  event.preventDefault();
                  setActive(true);
                  return;
                }
                // Opening the product: reset the card. Keyboard clicks
                // (detail 0) keep focus, so the closing modal can return it.
                setActive(false);
                if (event.detail > 0) event.currentTarget.blur();
              }}
              className="rounded-sm outline-none after:absolute after:inset-0 after:z-10 after:rounded-card focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-focus"
            >
              {product.name}
            </Link>
          </h2>
          <p className="text-body font-medium text-ink-warm-muted">
            {product.origin} · {product.roast}
          </p>
        </div>
        <p className="shrink-0 self-start pt-1 text-right">
          <span className="block text-body font-semibold tabular-nums">{product.price}</span>
          <span className="block text-small text-ink-warm-muted">{product.size}</span>
        </p>
      </div>

      <button
        type="button"
        data-theme="inverse"
        aria-label={`Add ${product.name} to cart`}
        onClick={(event) => {
          if (addToCart(product.slug, 1, { openPanel: false }) > 0) setAdded(true);
          setActive(false);
          if (event.detail > 0) event.currentTarget.blur();
        }}
        className="absolute top-4 right-4 z-20 grid size-12 place-items-center rounded-full bg-accent text-on-inverse transition-colors duration-200 hover:bg-accent-strong"
      >
        {added ? <CheckIcon className="size-5 animate-pop-in" /> : <BagPlusIcon />}
      </button>
    </article>
  );
}
