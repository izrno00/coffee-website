import type { CSSProperties } from "react";
import { Container } from "@/components/layout/Container";
import { ButtonLink } from "@/components/ui/Button";
import { getProducts } from "@/lib/business/products";
import { getCountryOutline } from "@/lib/geo/country-outline";
import { OriginGlobe, type GlobeOrigin } from "./OriginGlobe";

export function Hero() {
  const origins: GlobeOrigin[] = getProducts().map((product) => ({
    slug: product.slug,
    name: product.name,
    origin: product.origin,
    summary: product.summary,
    image: product.image,
    coordinates: product.coordinates,
    outline: getCountryOutline(product.countryCode).d,
  }));

  return (
    <section
      aria-labelledby="hero-title"
      data-theme="inverse"
      className="overflow-hidden bg-inverse text-on-inverse"
    >
      <Container className="grid items-center gap-12 pb-16 pt-10 sm:pb-20 sm:pt-12 lg:grid-cols-2 lg:gap-6 lg:pb-27 lg:pt-25">
        {/* Already on screen, so the fade-up runs on load (CSS) instead of on scroll. */}
        <div className="max-w-117 animate-fade-up">
          <p className="text-eyebrow font-medium uppercase">One-of-a-kind coffee</p>
          <h1
            id="hero-title"
            className="mt-1 text-display-compact font-semibold text-balance sm:text-display"
          >
            Exotic flavors in your cup
          </h1>
          <p className="mt-3 text-body font-medium text-on-inverse-muted">
            Each of our coffees carries the spirit of its origin, from the warm winds of East
            Africa to the lush Amazon rainforest and the misty highlands of Asia.
          </p>
          <ButtonLink href="/shop" className="mt-10 w-full sm:w-66">
            Browse all coffee
          </ButtonLink>
        </div>

        <div className="animate-fade-up" style={{ "--reveal-delay": "120ms" } as CSSProperties}>
          <OriginGlobe origins={origins} />
        </div>
      </Container>
    </section>
  );
}
