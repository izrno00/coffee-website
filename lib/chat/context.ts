import "server-only";

import { getConfig } from "@/lib/business/config";
import { getProduct } from "@/lib/business/products";
import type { Product } from "@/lib/business/schema";
import { centsToFreeShipping, formatCents, lineTotalCents, subtotalCents } from "@/lib/pricing";
import type { ChatRequest } from "./protocol";

/**
 * The page and cart the visitor has right now (Tech.md 7.6), rebuilt on the
 * server from validated data. Nothing the visitor typed ever reaches this text.
 */

export type ContextCartLine = { product: Product; quantity: number };

export type VisitorContext = {
  /** What the page is, for example "the product page for Tamale (tamale)", or "another page". */
  page: string;
  /** Slug of the product page the visitor is on, if any. */
  productSlug: string | null;
  /** Known products only, one line per slug, quantities clamped to 1 to the per-line limit. */
  cart: ContextCartLine[];
};

const STATIC_PAGES: Record<string, string> = {
  "/": "the home page",
  "/shop": "the shop page with all our coffees",
  "/about": "the About page",
  "/contact": "the Contact page",
  "/shipping": "the Shipping & returns page",
  "/privacy": "the Privacy page",
};

/** Maps a path to a fixed description. Unknown paths become "another page" and are never echoed. */
export function describePath(rawPath: string): { page: string; productSlug: string | null } {
  // Drop the query and hash, and a trailing slash ("/shop/" is "/shop").
  let path = rawPath.split(/[?#]/)[0] ?? "";
  if (path.length > 1) path = path.replace(/\/+$/, "");

  if (STATIC_PAGES[path]) return { page: STATIC_PAGES[path], productSlug: null };
  if (path === "/checkout" || path.startsWith("/checkout/")) return { page: "the checkout", productSlug: null };

  const productMatch = /^\/shop\/([a-z0-9-]+)$/.exec(path);
  if (productMatch) {
    const product = getProduct(productMatch[1]);
    if (product) {
      return { page: `the product page for ${product.name} (${product.slug})`, productSlug: product.slug };
    }
  }

  return { page: "another page", productSlug: null };
}

/** Keeps known slugs, merges repeated slugs and clamps quantities to 1 to the per-line limit. */
export function resolveCart(lines: ChatRequest["context"]["cart"]): ContextCartLine[] {
  const max = getConfig().shop.maxQuantityPerLine;
  const merged = new Map<string, ContextCartLine>();

  for (const line of lines) {
    const product = getProduct(line.slug);
    if (!product) continue;
    const quantity = (merged.get(product.slug)?.quantity ?? 0) + Math.round(line.quantity);
    merged.set(product.slug, { product, quantity: Math.min(max, Math.max(1, quantity)) });
  }

  return [...merged.values()];
}

export function resolveContext(context: ChatRequest["context"]): VisitorContext {
  return { ...describePath(context.path), cart: resolveCart(context.cart) };
}

export const cartSubtotalCents = (cart: ContextCartLine[]) =>
  subtotalCents(cart.map(({ product, quantity }) => ({ unitPrice: product.price, quantity })));

/** "Subtotal $42.00, $3.00 away from free standard shipping." */
export function describeSubtotal(subtotal: number): string {
  const missing = centsToFreeShipping(subtotal, getConfig().shop.freeShippingThreshold);
  return missing > 0
    ? `Subtotal ${formatCents(subtotal)}, ${formatCents(missing)} away from free standard shipping.`
    : `Subtotal ${formatCents(subtotal)}, which qualifies for free standard shipping.`;
}

/** "2 × Tamale ($42.00), 1 × Oruro ($19.00)" */
export const describeCartLines = (cart: ContextCartLine[]) =>
  cart
    .map(
      ({ product, quantity }) =>
        `${quantity} × ${product.name} (${formatCents(lineTotalCents(product.price, quantity))})`,
    )
    .join(", ");

/**
 * The text of the context system message, written as plain statements about
 * the visitor (C2: a bare "Page: … Cart: …" list was sometimes read as data
 * Mila couldn't vouch for). For example: "The visitor is on the product page
 * for Tamale (tamale). Their cart has 2 × Tamale ($42.00). Subtotal $42.00,
 * $3.00 away from free standard shipping."
 */
export function renderContext(context: VisitorContext): string {
  let page = `The visitor is on ${context.page}.`;
  // C8: "how much is this one?" on a product page still got "which coffee?" now and then (C7),
  // so the page line names the coffee, its price, and what "this one" means.
  const product = context.productSlug ? getProduct(context.productSlug) : undefined;
  if (product) {
    page += ` ${product.name} costs ${formatCents(lineTotalCents(product.price, 1))} for a ${product.sizeGrams} g bag. "This one", "this coffee" or "it" in their message means ${product.name}, so answer about ${product.name} directly and don't ask which coffee they mean.`;
  }
  if (context.cart.length === 0) return `${page} Their cart is empty.`;
  return `${page} Their cart has ${describeCartLines(context.cart)}. ${describeSubtotal(cartSubtotalCents(context.cart))}`;
}
