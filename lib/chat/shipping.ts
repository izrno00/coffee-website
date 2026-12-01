import "server-only";

import { DELIVERY_REGIONS, getConfig, type DeliveryRegion } from "@/lib/business/config";
import { centsToFreeShipping, isFreeStandardShipping } from "@/lib/pricing";
import { cartSubtotalCents, type ContextCartLine } from "./context";

/**
 * Shipping facts for one country and the visitor's cart, from the config
 * only. Mila's `get_shipping_quote` tool (C2) and quick answers mode (C6)
 * both word their answers from this.
 */

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

/** "GB" -> "the United Kingdom", "DE" -> "Germany", "EU" -> "the EU". */
export function countryName(code: string): string {
  if (code === "EU") return "the EU";
  const name = regionNames.of(code) ?? code;
  return /^(United|Netherlands|Czech Republic|Philippines|Bahamas)/.test(name) ? `the ${name}` : name;
}

/** "US", "CA" and "GB" have their own estimates; every other allowed country counts as EU. */
export const regionOf = (country: string): DeliveryRegion =>
  (DELIVERY_REGIONS as readonly string[]).includes(country) ? (country as DeliveryRegion) : "EU";

export type ShippingFacts = {
  /** Upper-case ISO code, "EU" for the EU as a whole. "UK" is read as "GB". */
  country: string;
  countryName: string;
  shipsThere: boolean;
  region: DeliveryRegion;
  standard: { price: number; days: readonly [number, number] };
  express: { price: number; days: readonly [number, number] };
  /** Free standard shipping from this subtotal (USD). */
  threshold: number;
  subtotalCents: number;
  freeStandard: boolean;
  /** Cents still missing for free standard shipping; 0 when it's already free. */
  missingCents: number;
};

export function shippingFacts(rawCountry: string, cart: ContextCartLine[]): ShippingFacts {
  const config = getConfig();
  const upper = rawCountry.toUpperCase();
  const country = upper === "UK" ? "GB" : upper;
  const region = regionOf(country);
  const estimate = config.checkout.deliveryEstimates[region];
  const threshold = config.shop.freeShippingThreshold;
  const subtotal = cartSubtotalCents(cart);
  const freeStandard = isFreeStandardShipping(subtotal, threshold);

  return {
    country,
    countryName: countryName(country),
    shipsThere: country === "EU" || config.checkout.allowedCountries.includes(country),
    region,
    standard: { price: config.checkout.shipping.standard.price, days: estimate.standard },
    express: { price: config.checkout.shipping.express.price, days: estimate.express },
    threshold,
    subtotalCents: subtotal,
    freeStandard,
    missingCents: freeStandard ? 0 : centsToFreeShipping(subtotal, threshold),
  };
}
