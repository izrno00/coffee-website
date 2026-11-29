import type { Metadata } from "next";
import { Logo } from "@/components/brand/Logo";
import { BackToCart } from "@/components/checkout/BackToCart";
import { Container } from "@/components/layout/Container";
import { HashLink } from "@/components/ui/HashLink";
import { getConfig } from "@/lib/business/config";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Checkout shell (owner, 2026-11-29): the site header and footer are hidden
 * here; only the logo and a way back to the cart remain, like a real shop.
 */
export default function CheckoutLayout({ children }: LayoutProps<"/checkout">) {
  const { name } = getConfig().business;
  return (
    <>
      <header data-theme="light" className="border-b border-border bg-background text-ink-warm">
        <Container className="flex h-header items-center justify-between gap-6">
          <HashLink href="/" aria-label={`${name}, home`} className="-m-1 rounded-sm p-1">
            <Logo className="h-auto w-36 sm:w-auto" />
          </HashLink>
          <BackToCart />
        </Container>
      </header>
      <main id="main" className="flex-1 bg-background pt-8 pb-16 text-ink-warm sm:pt-12 sm:pb-20">
        {children}
      </main>
    </>
  );
}
