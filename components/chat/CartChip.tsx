"use client";

import { useRef } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { getSnapshot as getCartLines } from "@/lib/cart-store";
import { AlertIcon, BagIcon, CheckIcon } from "@/components/ui/icons";
import { addedItems, undoCartAdd, type AppliedCartItem, type CartOps } from "@/lib/chat/cart";
import { fill } from "@/lib/chat/copy";
import type { BotConfig } from "./types";

type CartChipProps = {
  items: AppliedCartItem[];
  undone: boolean;
  copy: BotConfig["ui"]["cart"];
  onUndone: () => void;
};

const chipButton =
  "inline-flex h-11 items-center rounded-full px-4 text-small font-bold text-ink-warm transition-colors duration-200 hover:bg-surface-muted";

/** The real cart operations, with the panel kept closed and no toast while the chat is open (owner, C4 Q1). */
export function useCartOps(): CartOps {
  const { addToCart, setQuantity, removeFromCart, maxQuantity } = useCart();
  return {
    // Read from the store, not a render's snapshot, so it's current even mid-stream.
    quantityOf: (slug) => Math.min(getCartLines().find((line) => line.slug === slug)?.quantity ?? 0, maxQuantity),
    add: (slug, quantity) => addToCart(slug, quantity, { openPanel: false, toast: false }),
    set: setQuantity,
    remove: removeFromCart,
  };
}

/**
 * The confirmation under a cart change from Mila (UI-rules A10): what was
 * really added, any cap, then Undo and View cart. The bags were added when the
 * event arrived; this only shows the record and offers Undo.
 */
export function CartChip({ items, undone, copy, onUndone }: CartChipProps) {
  const { openCart, maxQuantity } = useCart();
  const cart = useCartOps();
  const max = String(maxQuantity);
  const canUndo = !undone && addedItems(items).length > 0;
  const viewRef = useRef<HTMLButtonElement>(null);

  const lines = items.map((item) => {
    const values = { quantity: String(item.quantity), name: item.name, max };
    if (item.quantity === 0) return fill(copy.full, values);
    return fill(item.capped ? copy.capped : copy.added, values);
  });

  return (
    <div className="w-full rounded-card border border-border-subtle bg-surface px-4 py-3 text-small text-ink-warm">
      {/* Announces "Removed from your cart" after Undo; the first text is read with Mila's reply. */}
      <div role="status" className="flex items-start gap-2">
        {undone ? (
          <BagIcon className="mt-0.5 size-4 shrink-0 text-ink-warm-muted" />
        ) : addedItems(items).length === 0 ? (
          // Nothing was added (the line was full): not a success check.
          <AlertIcon className="mt-0.75 size-4 shrink-0 text-ink-warm-muted" />
        ) : (
          <CheckIcon className="mt-0.75 size-4 shrink-0 text-bot-accent" />
        )}
        {undone ? (
          <p className="text-ink-warm-muted">{copy.undone}</p>
        ) : (
          <ul className="flex min-w-0 flex-col gap-1">
            {lines.map((line, index) => (
              <li key={index} className="wrap-anywhere">
                {line}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="mt-1 -ml-2 flex flex-wrap gap-1">
        {canUndo && (
          <button
            type="button"
            onClick={() => {
              undoCartAdd(items, cart);
              onUndone();
              // Undo disappears: keep focus on the chip.
              viewRef.current?.focus();
            }}
            className={chipButton}
          >
            {copy.undo}
          </button>
        )}
        <button ref={viewRef} type="button" onClick={openCart} className={chipButton}>
          {copy.viewCart}
        </button>
      </div>
    </div>
  );
}
