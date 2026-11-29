"use client";

import { usePathname } from "next/navigation";
import { useRef } from "react";
import { Logo } from "@/components/brand/Logo";
import { CartButton } from "@/components/cart/CartButton";
import { FloatingCartButton } from "@/components/cart/FloatingCartButton";
import { ButtonLink } from "@/components/ui/Button";
import { HashLink } from "@/components/ui/HashLink";
import { Container } from "./Container";
import { MobileMenu } from "./MobileMenu";
import { isCurrentPage, NAV_LINKS, SUBSCRIBE_LINK } from "./nav";

export type HeaderTone = "dark" | "light";

/**
 * Site header, shared by every page through the root layout. Home opens on the
 * espresso hero, so its header is espresso. Every other page has a light
 * background, so the header turns oat with espresso text and a thin divider
 * (owner, UI-rules B6).
 */
export function Header({ businessName }: { businessName: string }) {
  const pathname = usePathname();
  const tone: HeaderTone = pathname === "/" ? "dark" : "light";
  const light = tone === "light";
  const headerRef = useRef<HTMLElement>(null);

  return (
    <>
      <header
        ref={headerRef}
        data-theme={light ? "light" : "inverse"}
        className={`relative z-20 ${
          light
            ? "border-b border-border bg-background text-ink-warm"
            : "bg-inverse text-on-inverse"
        }`}
      >
        <Container className="flex h-header items-center gap-6">
          <div className="flex flex-1 items-center">
            <HashLink href="/" aria-label={`${businessName}, home`} className="-m-1 rounded-sm p-1">
              <Logo className="h-auto w-36 sm:w-auto" />
            </HashLink>
          </div>

          <nav aria-label="Main" className="hidden lg:block">
            <ul className="flex items-center gap-11">
              {NAV_LINKS.map((link) => {
                const current = isCurrentPage(link.href, pathname);
                return (
                  <li key={link.href}>
                    <HashLink
                      href={link.href}
                      aria-current={current ? "page" : undefined}
                      className={`rounded-sm text-body decoration-1 underline-offset-4 transition-colors duration-200 hover:underline ${
                        light
                          ? "text-ink-warm-muted hover:text-ink-warm aria-[current=page]:text-ink-warm"
                          : "text-on-inverse-muted hover:text-on-inverse aria-[current=page]:text-on-inverse"
                      } aria-[current=page]:underline`}
                    >
                      {link.label}
                    </HashLink>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="flex flex-1 items-center justify-end gap-3">
            <CartButton light={light} />
            <div className="hidden sm:block">
              <ButtonLink
                href={SUBSCRIBE_LINK.href}
                variant={light ? "primary" : "inverse"}
                size="sm"
                className="w-42"
              >
                {SUBSCRIBE_LINK.label}
              </ButtonLink>
            </div>
            <MobileMenu
              links={NAV_LINKS}
              subscribe={SUBSCRIBE_LINK}
              tone={tone}
              pathname={pathname}
            />
          </div>
        </Container>
      </header>
      {/* Takes over from the header's cart button once the header scrolls away. */}
      <FloatingCartButton headerRef={headerRef} />
    </>
  );
}
