"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect } from "react";

/** Set by `HashLink` when it starts a navigation to another page with no hash. */
let pending = false;

/** Ask for the next page to open at the very top, header included. */
export function scrollToTopAfterNavigation() {
  pending = true;
}

/**
 * Makes site links land at the very top of the new page (owner, 2026-11-29).
 * Next's own scroll stops at the top of the page content, just under the
 * header, so a link clicked low on a page hid the header. Runs in a layout
 * effect, before paint. Only `HashLink` navigations ask for it, so back and
 * forward keep their restored position and plain `Link`s (such as the product
 * modal) keep Next's default. Mounted once in the root layout.
 */
export function PageTopScroll() {
  const pathname = usePathname();

  useLayoutEffect(() => {
    // Back/forward: never override the restored position.
    const clear = () => {
      pending = false;
    };
    window.addEventListener("popstate", clear);
    return () => window.removeEventListener("popstate", clear);
  }, []);

  useLayoutEffect(() => {
    if (!pending) return;
    pending = false;
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);

  return null;
}
