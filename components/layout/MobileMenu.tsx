"use client";

import { HashLink } from "@/components/ui/HashLink";
import { useEffect, useId, useRef, useState } from "react";
import { CloseIcon, MenuIcon } from "@/components/ui/icons";
import type { HeaderTone } from "./Header";
import { isCurrentPage, type NavLink } from "./nav";

type MobileMenuProps = {
  links: NavLink[];
  subscribe: NavLink;
  /** Follows the header: espresso on Home, oat on light pages. */
  tone: HeaderTone;
  pathname: string;
};

/**
 * Below 1024px the nav collapses into a disclosure panel under the header
 * (the design has no mobile menu; UI-rules B6).
 */
export function MobileMenu({ links, subscribe, tone, pathname }: MobileMenuProps) {
  const light = tone === "light";
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <div className="lg:hidden">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((value) => !value)}
        className={`grid size-11 place-items-center rounded-full transition-colors duration-200 ${
          light
            ? "bg-surface-muted hover:bg-surface-muted-hover"
            : "bg-inverse-raised hover:bg-inverse-raised-hover"
        }`}
      >
        {open ? <CloseIcon /> : <MenuIcon />}
      </button>

      <div
        id={panelId}
        hidden={!open}
        className={`absolute inset-x-0 top-full border-t px-5 pb-8 pt-4 sm:px-8 ${
          light
            ? "border-b border-border bg-background"
            : "border-divider-inverse bg-inverse"
        }`}
      >
        <nav aria-label="Main">
          <ul className="flex flex-col">
            {links.map((link) => (
              <li key={link.href}>
                <HashLink
                  href={link.href}
                  onClick={() => setOpen(false)}
                  aria-current={isCurrentPage(link.href, pathname) ? "page" : undefined}
                  className={`flex h-12 items-center rounded-sm text-body decoration-1 underline-offset-4 transition-colors duration-200 aria-[current=page]:underline ${
                    light
                      ? "text-ink-warm-muted hover:text-ink-warm aria-[current=page]:text-ink-warm"
                      : "text-on-inverse-muted hover:text-on-inverse aria-[current=page]:text-on-inverse"
                  }`}
                >
                  {link.label}
                </HashLink>
              </li>
            ))}
          </ul>
        </nav>
        <HashLink
          href={subscribe.href}
          onClick={() => setOpen(false)}
          className={`mt-4 inline-flex h-11 w-42 items-center justify-center rounded-full text-body font-bold transition-colors duration-200 sm:hidden ${
            light
              ? "bg-accent text-on-inverse hover:bg-accent-strong"
              : "bg-inverse-raised hover:bg-inverse-raised-hover"
          }`}
        >
          {subscribe.label}
        </HashLink>
      </div>
    </div>
  );
}
