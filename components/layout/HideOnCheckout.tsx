"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Whether the page is part of checkout, where the site header and footer step aside. */
export function useIsCheckout() {
  return usePathname().startsWith("/checkout");
}

/**
 * Hides the site header and footer during checkout (owner, 2026-11-29): like
 * real shops, checkout shows only the logo and a way back to the cart.
 */
export function HideOnCheckout({ children }: { children: ReactNode }) {
  return useIsCheckout() ? null : children;
}
