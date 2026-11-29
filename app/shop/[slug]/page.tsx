import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Container } from "@/components/layout/Container";
import { ProductDetail } from "@/components/shop/ProductDetail";
import { HashLink } from "@/components/ui/HashLink";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { getConfig } from "@/lib/business/config";
import { getProduct, getProducts } from "@/lib/business/products";

export function generateStaticParams() {
  return getProducts().map((product) => ({ slug: product.slug }));
}

export async function generateMetadata({ params }: PageProps<"/shop/[slug]">): Promise<Metadata> {
  const product = getProduct((await params).slug);
  if (!product) return {};
  return {
    title: `${product.name}, ${product.origin} | Brew & Bean`,
    description: product.summary,
  };
}

/**
 * Full product page (Tech.md 5) for direct visits and shared links, including
 * the links on Mila's product cards. In-site navigation shows the modal instead.
 */
export default async function ProductPage({ params }: PageProps<"/shop/[slug]">) {
  const product = getProduct((await params).slug);
  if (!product) notFound();

  return (
    <main
      id="main"
      className="flex-1 bg-background pt-8 pb-16 text-ink-warm sm:pb-20 lg:pt-12 lg:pb-section"
    >
      <Container>
        <HashLink
          href="/shop"
          className="inline-flex min-h-11 items-center gap-2 rounded-sm text-body font-bold decoration-1 underline-offset-4 hover:underline"
        >
          <ArrowLeftIcon />
          All coffees
        </HashLink>
        <div className="mt-4 rounded-card bg-surface p-5 sm:p-10">
          <ProductDetail
            product={product}
            freeShippingThreshold={getConfig().shop.freeShippingThreshold}
            headingLevel="h1"
            headingId="product-title"
          />
        </div>
      </Container>
    </main>
  );
}
