"use client";

import { useId, useRef } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { BagIcon, CheckIcon, CloseIcon } from "@/components/ui/icons";
import { useDialog } from "@/components/ui/useDialog";
import { formatCents, isFreeStandardShipping } from "@/lib/pricing";
import { CartLine } from "./CartLine";
import { useCart } from "./CartProvider";
import { FreeShippingProgress } from "./FreeShippingProgress";

/**
 * Cart panel (PRD 3.3, UI-rules A9): slides in from the right, full screen on
 * phones. A native modal `<dialog>`, so focus is trapped, Esc closes it and
 * the page behind is inert.
 */
export function CartDrawer() {
  const cart = useCart();
  const { items, count, isOpen, closeCart, notice } = cart;
  const dialog = useDialog(isOpen, closeCart);
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const free = isFreeStandardShipping(cart.subtotalCents, cart.freeShippingThreshold);

  return (
    <dialog
      {...dialog}
      aria-labelledby={titleId}
      data-theme="light"
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-none translate-x-full bg-surface text-ink-warm shadow-overlay transition-[translate,overlay,display] transition-discrete duration-250 ease-out backdrop:bg-inverse/60 backdrop:opacity-0 backdrop:transition-[opacity,overlay,display] backdrop:transition-discrete backdrop:duration-250 open:translate-x-0 open:backdrop:opacity-100 sm:max-w-md sm:rounded-l-card starting:open:translate-x-full starting:open:backdrop:opacity-0"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-4 border-b border-border-subtle py-4 pr-4 pl-6">
          <h2
            ref={titleRef}
            id={titleId}
            tabIndex={-1}
            className="text-h4-compact font-semibold outline-none sm:text-h4"
          >
            Your cart
            {count > 0 && (
              <span className="text-body font-medium text-ink-warm-muted">
                {" "}
                ({count} {count === 1 ? "item" : "items"})
              </span>
            )}
          </h2>
          <button
            type="button"
            aria-label="Close cart"
            onClick={closeCart}
            className="grid size-11 shrink-0 place-items-center rounded-full bg-surface-muted transition-colors duration-200 hover:bg-surface-muted-hover"
          >
            <CloseIcon />
          </button>
        </div>

        <p role="status" className="contents">
          {notice && (
            <span className="flex items-start gap-2 border-b border-border-subtle bg-background px-6 py-3 text-small">
              <CheckIcon className="mt-0.5 shrink-0 text-accent" />
              {notice}
            </span>
          )}
        </p>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
            <span className="grid size-18 place-items-center rounded-full bg-background">
              <BagIcon className="size-8" />
            </span>
            <h3 className="mt-6 text-h4-compact font-semibold">Your cart is empty</h3>
            <p className="mt-2 max-w-72 text-body text-ink-warm-muted">
              Every bag is roasted to order and ships within 48 hours. Find your next favorite.
            </p>
            <ButtonLink href="/shop" onClick={closeCart} className="mt-8">
              Browse all coffee
            </ButtonLink>
          </div>
        ) : (
          <>
            <div className="px-6 pt-5 pb-1">
              <FreeShippingProgress
                subtotalCents={cart.subtotalCents}
                threshold={cart.freeShippingThreshold}
              />
            </div>

            <ul aria-label="Cart items" className="flex-1 divide-y divide-border-subtle overflow-y-auto px-6 scrollbar-thin">
              {items.map((item) => (
                <CartLine
                  key={item.product.slug}
                  item={item}
                  onRemoved={() => titleRef.current?.focus()}
                />
              ))}
            </ul>

            <div className="border-t border-border-subtle px-6 pt-5 pb-6">
              <dl className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-body font-bold">Subtotal</dt>
                  <dd className="text-h4-compact font-semibold tabular-nums">
                    {formatCents(cart.subtotalCents)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 text-small text-ink-warm-muted">
                  <dt>Shipping</dt>
                  <dd>{free ? "Free" : "Calculated at checkout"}</dd>
                </div>
              </dl>

              <ButtonLink href="/checkout" onClick={closeCart} className="mt-5 w-full">
                Checkout
              </ButtonLink>
              <button
                type="button"
                onClick={closeCart}
                className="mt-2 flex min-h-11 w-full items-center justify-center rounded-full text-body font-bold decoration-1 underline-offset-4 hover:underline"
              >
                Continue shopping
              </button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
