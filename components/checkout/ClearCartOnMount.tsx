"use client";

import { useEffect } from "react";
import { clearCart } from "@/lib/cart-store";

/** Rendered only on a confirmed order: the cart has been bought, so empty it. */
export function ClearCartOnMount() {
  useEffect(() => {
    clearCart();
  }, []);
  return null;
}
