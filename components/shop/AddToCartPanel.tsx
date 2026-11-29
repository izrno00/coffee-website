"use client";

import { useRouter } from "next/navigation";
import { createContext, use, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { Button } from "@/components/ui/Button";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { formatCents, lineTotalCents } from "@/lib/pricing";

/** True inside the product modal, so adding to the cart closes the modal first. */
export const InProductModalContext = createContext(false);

type AddToCartPanelProps = {
  slug: string;
  name: string;
  price: number;
};

/** Quantity stepper + "Add to cart" on the product modal and page (UI-rules A9). */
export function AddToCartPanel({ slug, name, price }: AddToCartPanelProps) {
  const { addToCart, maxQuantity } = useCart();
  const inModal = use(InProductModalContext);
  const router = useRouter();
  const [quantity, setQuantity] = useState(1);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <QuantityStepper
        value={quantity}
        max={maxQuantity}
        label={name}
        onChange={setQuantity}
        size="lg"
        className="bg-surface-muted"
      />
      <Button
        className="min-w-0 flex-1 sm:flex-none sm:px-12"
        onClick={() => {
          if (inModal) router.back();
          addToCart(slug, quantity);
          setQuantity(1);
        }}
      >
        Add to cart · <span className="tabular-nums">{formatCents(lineTotalCents(price, quantity))}</span>
      </Button>
    </div>
  );
}
