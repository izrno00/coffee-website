import "server-only";

import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

const BUSINESS_ID = process.env.BUSINESS_ID ?? "brew-and-bean";
const CONFIG_FILE = path.join(process.cwd(), "business", BUSINESS_ID, "config.json");

/**
 * `business/<id>/config.json` (Tech.md 4.2). Shop and checkout settings so
 * far; the chat, bot and lead settings are added in M2 and M6.
 */
const shippingRateSchema = z.object({
  label: z.string().min(1),
  price: z.number().nonnegative(),
  minBusinessDays: z.number().int().positive(),
  maxBusinessDays: z.number().int().positive(),
});

const configSchema = z.object({
  currency: z.literal("USD"),
  shop: z.object({
    /** Orders at or over this amount (USD) ship free, in every region (owner, 2026-11-29). */
    freeShippingThreshold: z.number().positive(),
    /** Highest quantity one cart line can hold (owner, 2026-11-29). */
    maxQuantityPerLine: z.number().int().positive(),
  }),
  /** Stripe test-mode checkout (owner, 2026-11-29; PRD 3.3). */
  checkout: z.object({
    /** ISO 3166-1 alpha-2 codes Stripe may ship to: US, CA, GB and the EU 27. */
    allowedCountries: z.array(z.string().regex(/^[A-Z]{2}$/)).min(1),
    shipping: z.object({
      /** Free when the cart subtotal reaches `shop.freeShippingThreshold`. */
      standard: shippingRateSchema,
      express: shippingRateSchema,
    }),
    /** Test promo code, created in Stripe by `scripts/stripe-setup.mjs`. */
    promoCode: z.object({
      code: z.string().regex(/^[A-Z0-9]+$/),
      percentOff: z.number().positive().max(100),
    }),
  }),
});

export type BusinessConfig = z.infer<typeof configSchema>;

let cache: BusinessConfig | undefined;

/** Reads and validates the config once per server instance. Invalid config fails the build. */
export function getConfig(): BusinessConfig {
  if (cache) return cache;

  const parsed = configSchema.safeParse(JSON.parse(fs.readFileSync(CONFIG_FILE, "utf-8")));
  if (!parsed.success) {
    throw new Error(`Invalid ${BUSINESS_ID}/config.json:\n${z.prettifyError(parsed.error)}`);
  }

  cache = parsed.data;
  return cache;
}
