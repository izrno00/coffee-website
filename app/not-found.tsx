import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { ButtonLink } from "@/components/ui/Button";

export const metadata: Metadata = {
  title: "Page not found | Brew & Bean",
};

/**
 * On-brand 404 (UI-rules A12). It also replaces Next's default 404, whose inline
 * `body` styles (white text in dark mode) stayed on the page after navigating
 * away and turned our text white.
 */
export default function NotFound() {
  return (
    <main id="main" className="flex flex-1 items-center bg-background py-16 sm:py-20 lg:py-section">
      <Container className="text-center">
        <p className="text-eyebrow font-medium uppercase">Error 404</p>
        <h1 className="mt-2 text-h2-compact font-semibold text-balance sm:text-h2">
          We couldn&apos;t find that page
        </h1>
        <p className="mx-auto mt-3 max-w-138 text-body text-ink-muted">
          The page you&apos;re looking for may have moved, or it&apos;s still brewing. Let&apos;s
          get you back to the good stuff.
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-4">
          <ButtonLink href="/">Back to home</ButtonLink>
          <ButtonLink href="/shop" variant="secondary">
            Browse all coffee
          </ButtonLink>
        </div>
      </Container>
    </main>
  );
}
