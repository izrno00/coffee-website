"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";
import { scrollToTopAfterNavigation } from "@/components/layout/PageTopScroll";

type HashLinkProps = ComponentProps<typeof Link>;

/**
 * `next/link` that handles links to a section on the current page (`/#our-coffee`
 * while on `/`). Next treats a click on the URL you're already on as a refresh:
 * it refetches and re-renders the page and doesn't scroll. Here we scroll to the
 * section ourselves and only update the hash. A link to the current page with
 * no hash (the logo, "Home" on /) scrolls back to the top. Links to other
 * pages navigate as usual and open at the very top (`PageTopScroll`); links to
 * a section on another page let Next scroll to that section.
 */
export function HashLink({ href, onNavigate, ...props }: HashLinkProps) {
  const pathname = usePathname();

  return (
    <Link
      href={href}
      onNavigate={(event) => {
        onNavigate?.(event);
        if (typeof href !== "string") return;

        const [path, hash] = href.split("#");
        if ((path || pathname) !== pathname) {
          // Another page: open it at the very top, header included.
          if (!hash) scrollToTopAfterNavigation();
          return;
        }

        // Link to the page you're on (logo, "Home" on /): back to the top.
        if (!hash) {
          event.preventDefault();
          window.scrollTo({ top: 0 });
          if (window.location.hash) {
            window.history.pushState(window.history.state, "", pathname);
          }
          return;
        }

        const target = document.getElementById(hash);
        if (!target) return;

        event.preventDefault();
        // Smooth (or instant with reduced motion) via `scroll-behavior` in globals.css.
        target.scrollIntoView({ block: "start" });
        if (window.location.hash !== `#${hash}`) {
          window.history.pushState(window.history.state, "", `#${hash}`);
        }
      }}
      {...props}
    />
  );
}
