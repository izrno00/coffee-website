import Image from "next/image";
import Link from "next/link";
import { Container } from "@/components/layout/Container";
import { ButtonLink } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";
import { ArrowRightIcon } from "@/components/ui/icons";
import { AromaIcon, CaffeineIcon, IntensityIcon } from "@/components/ui/stat-icons";
import { brewMethodLabel, formatPrice, roastLabel } from "@/lib/business/format";
import { getProducts } from "@/lib/business/products";
import type { Product } from "@/lib/business/schema";
import { getAfricaCountryPath, getAfricaMap } from "@/lib/geo/africa-map";
import { getCountryOutline } from "@/lib/geo/country-outline";
import { FlavorTabs } from "./FlavorTabs";
import { SelectionCard } from "./SelectionCard";
import { StatMeter } from "./StatMeter";

const MAP_SYMBOL_ID = "africa-map";

/**
 * Homepage section 2 (Figma node 19:825): the two new flavors with a tab switch,
 * then "Our selection" with three coffee cards. Anchor `#our-coffee`.
 */
export function CoffeeRange() {
  const products = getProducts();
  const newFlavors = products.filter((product) => product.isNew).slice(0, 2);
  const selection = products.filter((product) => product.featured && !product.isNew).slice(0, 3);
  const map = getAfricaMap();

  return (
    <section
      id="our-coffee"
      aria-labelledby="new-flavors-title"
      className="overflow-x-clip bg-background py-16 sm:py-20 lg:py-section"
    >
      {/* Shared Africa map, drawn once and reused by both featured panels. */}
      <svg aria-hidden="true" focusable="false" className="absolute size-0 overflow-hidden">
        <symbol id={MAP_SYMBOL_ID} viewBox={`0 0 ${map.width} ${map.height}`}>
          {map.countries.map((country) => (
            <path key={country.code} d={country.d} />
          ))}
        </symbol>
      </svg>

      <Container>
        <Reveal className="mx-auto max-w-140 text-center">
          <p className="text-eyebrow font-medium uppercase">New flavors</p>
          <h2
            id="new-flavors-title"
            className="mx-auto mt-2 max-w-138 text-h2-compact font-semibold text-balance sm:text-h2"
          >
            Two new flavors worth waking up for
          </h2>
          <p className="mt-2.5 text-body font-medium text-ink-muted">
            Our latest arrivals come straight from the hills of East Africa. Whether you love a
            bright, juicy cup or something sweet and gentle, one of these two new flavors was
            roasted just for you.
          </p>
        </Reveal>

        <Reveal className="mt-12 lg:mt-20">
          <FlavorTabs
            label="New flavors"
            tabs={newFlavors.map((product) => ({
              id: product.slug,
              label: product.name,
              panel: <FlavorPanel product={product} />,
            }))}
          />
        </Reveal>

        <Reveal className="mt-24 text-center lg:mt-40">
          <p className="text-eyebrow font-medium uppercase">Our coffee</p>
          <h2 className="mt-2 text-h2-compact font-semibold sm:text-h2">Our selection</h2>
        </Reveal>

        <ul className="mt-12 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:mt-28 lg:grid-cols-3">
          {selection.map((product, index) => (
            <SelectionItem key={product.slug} product={product} delay={index * 120} />
          ))}
        </ul>

        <Reveal className="mt-16 flex justify-center lg:mt-29.5">
          <ButtonLink href="/shop" variant="secondary" size="lg" className="w-full sm:w-90">
            All coffees
          </ButtonLink>
        </Reveal>
      </Container>
    </section>
  );
}

function FlavorPanel({ product }: { product: Product }) {
  return (
    <div className="flex flex-col items-center gap-10 lg:flex-row lg:gap-12.75">
      {/* Bag over the Africa map, origin country tinted green (design proportions 622 × 557). */}
      <div className="relative aspect-622/557 w-full max-w-155.5 shrink-0">
        <svg
          viewBox="0 0 456 492"
          aria-hidden="true"
          focusable="false"
          className="absolute left-4/15 top-1/17 h-15/17 w-11/15"
        >
          <use href={`#${MAP_SYMBOL_ID}`} className="fill-map-land stroke-surface" strokeWidth={1} />
          <path
            d={getAfricaCountryPath(product.countryCode)}
            className="fill-accent-band/20 stroke-accent-band/80"
            strokeWidth={1}
          />
        </svg>
        <Image
          src={product.image}
          alt={`${product.name}, ${product.sizeGrams} g bag`}
          width={292}
          height={557}
          sizes="(min-width: 1024px) 292px, 47vw"
          className="absolute left-1/9 top-0 h-full w-auto"
        />
      </div>

      <div className="w-full max-w-92.5">
        <h3 className="text-h3-compact font-semibold sm:text-h3">{product.name}</h3>
        <p className="mt-2 text-body font-medium text-ink-muted">{product.description}</p>
        <ul className="mt-10 flex flex-col gap-5 lg:mt-12">
          <StatMeter label="Intensity" value={product.intensity} icon={<IntensityIcon />} />
          <StatMeter label="Aroma" value={product.aroma} icon={<AromaIcon />} />
          <StatMeter label="Caffeine" value={product.caffeine} icon={<CaffeineIcon />} />
        </ul>
      </div>
    </div>
  );
}

function SelectionItem({ product, delay }: { product: Product; delay: number }) {
  const outline = getCountryOutline(product.countryCode, 56);

  return (
    <Reveal as="li" delay={delay}>
      <article aria-labelledby={`selection-${product.slug}`}>
        <SelectionCard image={product.image} imageAlt={`${product.name}, ${product.sizeGrams} g bag`}>
          <p className="text-eyebrow font-medium uppercase text-ink-muted">
            {roastLabel(product.roast)} · {product.sizeGrams} g
          </p>
          <p className="mt-2 text-body font-medium">{product.summary}</p>

          <p className="mt-5 text-small font-semibold">Flavor notes</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {product.notes.map((note) => (
              <li key={note} className="rounded-full bg-background px-3 py-1 text-small text-ink-muted">
                {note}
              </li>
            ))}
          </ul>

          <p className="mt-5 text-small font-semibold">Best brewed with</p>
          <p className="mt-1 text-small text-ink-muted">
            {product.brewMethods.map(brewMethodLabel).join(", ")}
          </p>

          <div className="mt-6 flex items-center justify-between gap-4 border-t border-border-subtle pt-5">
            <p className="text-h4 font-semibold tabular-nums">
              {formatPrice(product.price)}
              <span className="text-small font-medium text-ink-muted"> / {product.sizeGrams} g</span>
            </p>
            <Link
              href={`/shop/${product.slug}`}
              scroll={false}
              className="inline-flex min-h-11 items-center gap-1 rounded-sm text-body font-bold text-accent decoration-1 underline-offset-4 hover:underline"
            >
              View coffee
              <ArrowRightIcon />
            </Link>
          </div>
        </SelectionCard>

        <div className="mt-5 flex items-center gap-5">
          <svg
            viewBox={`0 0 ${outline.size} ${outline.size}`}
            width={outline.size}
            height={outline.size}
            aria-hidden="true"
            focusable="false"
            className="size-14 shrink-0"
          >
            <path d={outline.d} className="fill-icon/20 stroke-icon" strokeWidth={1.25} strokeLinejoin="round" />
          </svg>
          <div>
            <h3 id={`selection-${product.slug}`} className="text-h3-compact font-semibold sm:text-h3">
              {product.name}
            </h3>
            <p className="text-body font-medium text-ink-muted">{product.origin}</p>
          </div>
        </div>
      </article>
    </Reveal>
  );
}
