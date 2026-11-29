import { Suspense } from "react";
import { ProductDetail, ProductDetailSkeleton } from "@/components/shop/ProductDetail";
import { ProductModal } from "@/components/shop/ProductModal";
import { getConfig } from "@/lib/business/config";
import { getProduct, getProducts } from "@/lib/business/products";

const TITLE_ID = "product-modal-title";

export function generateStaticParams() {
  return getProducts().map((product) => ({ slug: product.slug }));
}

/**
 * `/shop/[slug]` reached by in-site navigation: the product opens as a modal
 * (Tech.md 5). The modal shell opens at once; reading `params` sits behind
 * Suspense so the navigation stays instant (Next instant-navigation guide).
 */
export default function ProductModalPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <ProductModal titleId={TITLE_ID}>
      <Suspense fallback={<ProductDetailSkeleton />}>
        <ModalContent params={params} />
      </Suspense>
    </ProductModal>
  );
}

async function ModalContent({ params }: { params: Promise<{ slug: string }> }) {
  const product = getProduct((await params).slug);
  if (!product) return null;

  return (
    <ProductDetail
      product={product}
      freeShippingThreshold={getConfig().shop.freeShippingThreshold}
      headingLevel="h2"
      headingId={TITLE_ID}
    />
  );
}
