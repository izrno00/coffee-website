import Image from "next/image";
import { TruckIcon } from "@/components/ui/icons";
import { brewMethodLabel, formatPrice, roastLabel } from "@/lib/business/format";
import type { Product } from "@/lib/business/schema";
import { getCountryOutline } from "@/lib/geo/country-outline";
import { AddToCartPanel } from "./AddToCartPanel";
import { CountryOutline } from "./CountryOutline";

type ProductDetailProps = {
  product: Product;
  freeShippingThreshold: number;
  /** h1 on the full page, h2 inside the modal. */
  headingLevel: "h1" | "h2";
  headingId: string;
};

/** Placeholder while the modal's product streams in: same layout, quiet oat blocks. */
export function ProductDetailSkeleton() {
  return (
    <div aria-busy="true" className="grid gap-8 lg:grid-cols-2 lg:gap-12">
      <span className="sr-only">Loading coffee details</span>
      <div className="aspect-4/5 rounded-card bg-background lg:aspect-auto lg:min-h-140" />
      <div aria-hidden="true" className="flex flex-col gap-4">
        <div className="h-4 w-32 rounded-full bg-background" />
        <div className="h-12 w-56 rounded-full bg-background" />
        <div className="h-6 w-40 rounded-full bg-background" />
        <div className="mt-4 h-24 rounded-card bg-background" />
        <div className="mt-4 h-14 w-80 max-w-full rounded-full bg-background" />
      </div>
    </div>
  );
}

/** The "**Suits:** text" line from the product file body (Tech.md 4.3). */
function parseSuits(body: string) {
  for (const line of body.split("\n")) {
    const match = /^\*\*Suits:\*\*\s*(.+)$/.exec(line.trim());
    if (match) return match[1];
  }
  return null;
}

/**
 * Product detail (PRD 3.2), shared by the modal and the full `/shop/[slug]`
 * page: photo on an oat panel, details and Add to cart beside it. From 1024 px
 * the photo panel takes the height of the details column, so the modal fits
 * the screen (three facts only: flavor notes, brew methods, who it's for).
 */
export function ProductDetail({
  product,
  freeShippingThreshold,
  headingLevel: Heading,
  headingId,
}: ProductDetailProps) {
  const suits = parseSuits(product.body);

  return (
    <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
      <div className="relative aspect-4/5 overflow-hidden rounded-card bg-background lg:aspect-auto">
        {product.isNew && (
          <span className="absolute top-4 left-4 z-10 rounded-full bg-highlight px-3 py-1 text-eyebrow font-semibold uppercase text-inverse">
            New
          </span>
        )}
        <div className="absolute inset-x-8 inset-y-10">
          <Image
            src={product.image}
            alt={`${product.name}, ${product.sizeGrams} g bag`}
            fill
            loading="eager"
            sizes="(min-width: 1024px) 420px, 90vw"
            className="object-contain"
          />
        </div>
      </div>

      <div className="flex flex-col">
        <p className="text-eyebrow font-medium uppercase text-ink-warm-muted">
          {roastLabel(product.roast)} · {product.sizeGrams} g
        </p>
        <Heading id={headingId} className="mt-1 text-h2-compact font-semibold text-balance sm:text-h2">
          {product.name}
        </Heading>
        <div className="mt-2 flex items-center gap-3">
          <CountryOutline outline={getCountryOutline(product.countryCode, 40)} className="size-10" />
          <p className="text-body font-medium text-ink-warm-muted">
            {product.region}, {product.origin}
          </p>
        </div>

        <p className="mt-6 text-h4 font-semibold tabular-nums">
          {formatPrice(product.price)}
          <span className="text-small font-medium text-ink-warm-muted"> / {product.sizeGrams} g</span>
        </p>
        <p className="mt-3 text-body text-ink-warm-muted">{product.description}</p>

        <div className="mt-6">
          <AddToCartPanel slug={product.slug} name={product.name} price={product.price} />
          <p className="mt-4 flex items-center gap-2 text-small text-ink-warm-muted">
            <TruckIcon className="size-5 shrink-0" />
            Free shipping over ${freeShippingThreshold}. Ships within 48 hours of roasting.
          </p>
        </div>

        <div className="mt-6 grid gap-5 border-t border-border-subtle pt-6">
          <div>
            <h3 className="text-small font-semibold">Flavor notes</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
              {product.notes.map((note) => (
                <li
                  key={note}
                  className="rounded-full bg-background px-3 py-1 text-small text-ink-warm-muted"
                >
                  {note}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-small font-semibold">Best brewed with</h3>
            <p className="mt-1 text-small text-ink-warm-muted">
              {product.brewMethods.map(brewMethodLabel).join(", ")}
            </p>
          </div>
          {suits && (
            <div>
              <h3 className="text-small font-semibold">Who it&apos;s for</h3>
              <p className="mt-1 text-small text-ink-warm-muted">{suits}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
