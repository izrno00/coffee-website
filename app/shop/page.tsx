import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { Newsletter } from "@/components/home/Newsletter";
import { Container } from "@/components/layout/Container";
import { ProductCard } from "@/components/shop/ProductCard";
import { Reveal } from "@/components/ui/Reveal";
import { TruckIcon } from "@/components/ui/icons";
import { getConfig } from "@/lib/business/config";
import { brewMethodLabel, formatPrice, roastLabel } from "@/lib/business/format";
import { getProducts } from "@/lib/business/products";
import { getCountryOutline } from "@/lib/geo/country-outline";

export const metadata: Metadata = {
  title: "Shop all coffee",
  description: `Twelve single-origin coffees, roasted to order in Portland and shipped within 48 hours. Free shipping on orders of $${getConfig().shop.freeShippingThreshold} or more.`,
};

/**
 * Shop (PRD 3.1, UI-rules A12): intro with the free-shipping note, the grid of
 * all 12 coffees (no filters or sorting), then the newsletter band.
 */
export default function ShopPage() {
  const products = getProducts();
  const { freeShippingThreshold } = getConfig().shop;

  return (
    <main id="main" className="flex-1 bg-background text-ink-warm">
      <section aria-labelledby="shop-title" className="pt-10 pb-16 sm:pt-12 sm:pb-20 lg:pt-25 lg:pb-section">
        <Container>
          <div className="grid gap-8 lg:grid-cols-12 lg:items-end lg:gap-6">
            <div className="animate-fade-up lg:col-span-6">
              <p className="text-eyebrow font-medium uppercase">Shop</p>
              <h1
                id="shop-title"
                className="mt-1 text-display-compact font-semibold text-balance sm:text-display"
              >
                All our coffees
              </h1>
              <p className="mt-3 max-w-114 text-body font-medium text-ink-warm-muted">
                Twelve single origins, roasted to order and shipped within 48 hours.
              </p>
            </div>

            <div
              className="flex animate-fade-up items-center gap-5 rounded-card bg-surface p-5 sm:p-6 lg:col-span-5 lg:col-start-8"
              style={{ "--reveal-delay": "120ms" } as CSSProperties}
            >
              <span className="grid size-14 shrink-0 place-items-center rounded-full bg-background text-icon">
                <TruckIcon />
              </span>
              <div>
                <p className="text-body font-bold">
                  Free shipping on orders of ${freeShippingThreshold} or more
                </p>
                <p className="mt-1 text-small text-ink-warm-muted">
                  To the US, Canada, UK and EU. Every bag ships within 48 hours of roasting.
                </p>
              </div>
            </div>
          </div>

          <ul className="mt-12 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:mt-20 lg:grid-cols-3">
            {products.map((product, index) => (
              <Reveal as="li" key={product.slug} delay={(index % 3) * 120}>
                <ProductCard
                  eager={index < 3}
                  product={{
                    slug: product.slug,
                    name: product.name,
                    origin: product.origin,
                    image: product.image,
                    isNew: product.isNew,
                    roast: roastLabel(product.roast),
                    roastAndSize: `${roastLabel(product.roast)} · ${product.sizeGrams} g`,
                    summary: product.summary,
                    notes: product.notes,
                    brewMethods: product.brewMethods.map(brewMethodLabel).join(", "),
                    price: formatPrice(product.price),
                    size: `${product.sizeGrams} g`,
                    outline: getCountryOutline(product.countryCode, 56),
                  }}
                />
              </Reveal>
            ))}
          </ul>
        </Container>
      </section>

      <Newsletter />
    </main>
  );
}
