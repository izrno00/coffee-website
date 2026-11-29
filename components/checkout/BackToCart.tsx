"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCart } from "@/components/cart/CartProvider";
import { HashLink } from "@/components/ui/HashLink";
import { ArrowLeftIcon } from "@/components/ui/icons";

const linkClass =
  "inline-flex min-h-11 items-center gap-2 rounded-full px-2 text-body font-bold decoration-1 underline-offset-4 hover:underline";

/**
 * Checkout header link. During checkout it leaves for the shop with the cart
 * panel open (cart intact); after the order the cart is empty, so it simply
 * goes back to the shop.
 */
export function BackToCart() {
  const router = useRouter();
  const pathname = usePathname();
  const { openCart } = useCart();

  if (pathname.startsWith("/checkout/success")) {
    return (
      <HashLink href="/shop" className={linkClass}>
        <ArrowLeftIcon />
        Back to shop
      </HashLink>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        router.push("/shop");
        openCart();
      }}
      className={linkClass}
    >
      <ArrowLeftIcon />
      Back to cart
    </button>
  );
}
