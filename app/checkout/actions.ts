"use server";

import { headers } from "next/headers";
import type Stripe from "stripe";
import { z } from "zod";
import { getConfig } from "@/lib/business/config";
import { roastLabel } from "@/lib/business/format";
import { getProduct } from "@/lib/business/products";
import { isFreeStandardShipping, subtotalCents, toCents } from "@/lib/pricing";
import { getStripe } from "@/lib/stripe";

const linesSchema = z
  .array(
    z.object({
      slug: z.string().regex(/^[a-z0-9-]+$/),
      quantity: z.number().int().positive(),
    }),
  )
  .min(1)
  .max(50);

export type CheckoutSessionResult =
  | { ok: true; clientSecret: string }
  | { ok: false; reason: "empty" | "not-configured" | "error" };

/**
 * Creates an embedded Stripe Checkout Session (test mode) from the browser
 * cart. Only slugs and quantities come from the browser: names and prices are
 * looked up in the catalogue here, and quantities are capped, so a tampered
 * cart can't change what's charged (Tech.md 16).
 */
export async function createCheckoutSession(input: unknown): Promise<CheckoutSessionResult> {
  const stripe = getStripe();
  if (!stripe) return { ok: false, reason: "not-configured" };

  const parsed = linesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "empty" };

  const { business, shop, checkout } = getConfig();
  const origin = await getOrigin();
  // Stripe fetches product photos itself, so it can only show them from a public site.
  const publicImages = !/localhost|127\.0\.0\.1/.test(origin);

  const items = parsed.data.flatMap((line) => {
    const product = getProduct(line.slug);
    if (!product) return [];
    return [{ product, quantity: Math.min(line.quantity, shop.maxQuantityPerLine) }];
  });
  if (items.length === 0) return { ok: false, reason: "empty" };

  const subtotal = subtotalCents(
    items.map((item) => ({ unitPrice: item.product.price, quantity: item.quantity })),
  );
  const freeStandard = isFreeStandardShipping(subtotal, shop.freeShippingThreshold);
  const { standard, express } = checkout.shipping;

  try {
    const session = await stripe.checkout.sessions.create({
      ui_mode: "embedded_page",
      mode: "payment",
      currency: "usd",
      locale: "en",
      line_items: items.map(({ product, quantity }) => ({
        quantity,
        price_data: {
          currency: "usd",
          unit_amount: toCents(product.price),
          product_data: {
            name: product.name,
            description: `${product.origin} · ${roastLabel(product.roast)} · ${product.sizeGrams} g`,
            images: publicImages ? [`${origin}${product.image}`] : undefined,
            metadata: { slug: product.slug },
          },
        },
      })),
      shipping_address_collection: {
        allowed_countries:
          checkout.allowedCountries as Stripe.Checkout.SessionCreateParams.ShippingAddressCollection.AllowedCountry[],
      },
      shipping_options: [
        shippingOption(
          freeStandard ? `Free ${standard.label.toLowerCase()}` : standard.label,
          freeStandard ? 0 : toCents(standard.price),
          standard,
        ),
        shippingOption(express.label, toCents(express.price), express),
      ],
      allow_promotion_codes: true,
      // Cards only (owner, 2026-11-29): no Link, no redirect-based methods.
      allowed_payment_method_types: ["card"],
      wallet_options: { link: { display: "never" } },
      // Keep prices in USD instead of converting to the visitor's currency.
      adaptive_pricing: { enabled: false },
      submit_type: "pay",
      branding_settings: {
        display_name: business.name,
        background_color: "#fdfdfd",
        button_color: "#45643d",
        border_style: "pill",
        font_family: "montserrat",
      },
      return_url: `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      metadata: { source: `${business.name} demo` },
    });

    if (!session.client_secret) return { ok: false, reason: "error" };
    return { ok: true, clientSecret: session.client_secret };
  } catch (error) {
    console.error("Stripe checkout session failed:", error);
    return { ok: false, reason: "error" };
  }
}

function shippingOption(
  label: string,
  amount: number,
  rate: { minBusinessDays: number; maxBusinessDays: number },
): Stripe.Checkout.SessionCreateParams.ShippingOption {
  return {
    shipping_rate_data: {
      type: "fixed_amount",
      display_name: label,
      fixed_amount: { amount, currency: "usd" },
      delivery_estimate: {
        minimum: { unit: "business_day", value: rate.minBusinessDays },
        maximum: { unit: "business_day", value: rate.maxBusinessDays },
      },
    },
  };
}

/** The site's own origin, for the return URL and product photos. */
async function getOrigin() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) return configured.replace(/\/$/, "");
  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host") ?? "localhost:3000";
  const proto = list.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
