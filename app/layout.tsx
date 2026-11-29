import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import { CartProvider } from "@/components/cart/CartProvider";
import { ChatWidget } from "@/components/chat/ChatWidget";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { HideOnCheckout } from "@/components/layout/HideOnCheckout";
import { PageTopScroll } from "@/components/layout/PageTopScroll";
import { getChatWidgetProps, getConfig } from "@/lib/business/config";
import { validateBusiness } from "@/lib/business/knowledge";
import { getProducts } from "@/lib/business/products";
import "./globals.css";

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export function generateMetadata(): Metadata {
  const { business } = getConfig();
  return {
    // Child pages set a short title; the business name is added here (Next metadata, title.template).
    title: { default: `${business.name} | ${business.tagline}`, template: `%s | ${business.name}` },
    description: business.description,
  };
}

export default function RootLayout({ children, modal }: LayoutProps<"/">) {
  // Config, products and Mila's knowledge are validated once per server instance,
  // so a mistake in business/<id>/ fails `next build` with a readable message.
  validateBusiness();
  const { business, shop } = getConfig();
  // Only what the cart needs crosses to the browser (Tech.md 4.1).
  const cartProducts = getProducts().map(({ slug, name, origin, roast, price, image, sizeGrams }) => ({
    slug,
    name,
    origin,
    roast,
    price,
    image,
    sizeGrams,
  }));

  return (
    <html lang="en" className={`${poppins.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <a
          href="#main"
          className="sr-only z-50 rounded-full bg-surface px-6 py-3 text-body font-bold text-ink focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Skip to content
        </a>
        <PageTopScroll />
        <CartProvider
          products={cartProducts}
          freeShippingThreshold={shop.freeShippingThreshold}
          maxQuantity={shop.maxQuantityPerLine}
        >
          <HideOnCheckout>
            <Header businessName={business.name} />
          </HideOnCheckout>
          {children}
          <HideOnCheckout>
            <Footer />
          </HideOnCheckout>
          {/* Product modal (intercepted /shop/[slug]); empty on every other route. */}
          {modal}
          {/* Mila (Chat-roadmap C3): only the launcher ships on first paint. */}
          <ChatWidget {...getChatWidgetProps()} products={cartProducts.map(({ slug, name }) => ({ slug, name }))} />
        </CartProvider>
      </body>
    </html>
  );
}
