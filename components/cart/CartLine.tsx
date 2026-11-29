"use client";

import Image from "next/image";
import Link from "next/link";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { TrashIcon } from "@/components/ui/icons";
import { formatPrice, roastLabel } from "@/lib/business/format";
import { formatCents } from "@/lib/pricing";
import { useCart, type CartItem } from "./CartProvider";

/** One cart line: photo, name, details, unit price, stepper, remove, line total (UI-rules A9). */
export function CartLine({ item, onRemoved }: { item: CartItem; onRemoved: () => void }) {
  const { setQuantity, removeFromCart, closeCart, maxQuantity } = useCart();
  const { product, quantity } = item;

  return (
    <li className="flex gap-4 py-5">
      <div className="relative h-24 w-18 shrink-0 overflow-hidden rounded-sm bg-background">
        <Image
          src={product.image}
          alt=""
          fill
          sizes="72px"
          className="object-contain p-2"
        />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link
              href={`/shop/${product.slug}`}
              scroll={false}
              onClick={closeCart}
              className="rounded-sm text-body font-bold decoration-1 underline-offset-4 hover:underline"
            >
              {product.name}
            </Link>
            <p className="text-small text-ink-warm-muted">
              {product.origin} · {roastLabel(product.roast)} · {product.sizeGrams} g
            </p>
            <p className="text-small text-ink-warm-muted tabular-nums">
              {formatPrice(product.price)} each
            </p>
          </div>
          <p className="text-body font-semibold tabular-nums">{formatCents(item.totalCents)}</p>
        </div>

        <div className="mt-3 flex items-center justify-between gap-3">
          <QuantityStepper
            value={quantity}
            max={maxQuantity}
            label={product.name}
            onChange={(value) => setQuantity(product.slug, value)}
            className="bg-background"
          />
          <button
            type="button"
            aria-label={`Remove ${product.name} from cart`}
            onClick={() => {
              removeFromCart(product.slug);
              onRemoved();
            }}
            className="-mr-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-small text-ink-warm-muted transition-colors duration-200 hover:bg-border-subtle hover:text-ink-warm"
          >
            <TrashIcon />
            Remove
          </button>
        </div>
        {quantity >= maxQuantity && (
          <p className="mt-2 text-small text-ink-warm-muted">
            Limit of {maxQuantity} bags per coffee.
          </p>
        )}
      </div>
    </li>
  );
}
