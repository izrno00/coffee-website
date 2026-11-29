import "server-only";

import Stripe from "stripe";

let client: Stripe | undefined;

/**
 * Server-side Stripe client, or `null` when the keys aren't set (the checkout
 * page then says checkout isn't set up). **Test mode only** (PRD 3.3): a live
 * key is refused, so no real payment can ever be taken.
 */
export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  if (!key.startsWith("sk_test_")) {
    throw new Error("STRIPE_SECRET_KEY must be a test key (sk_test_…). Live keys are not allowed.");
  }
  client ??= new Stripe(key);
  return client;
}

/** The browser-safe key, or `null` when it's missing or not a test key. */
export function getPublishableKey(): string | null {
  const key = process.env.STRIPE_PUBLISHABLE_KEY;
  return key?.startsWith("pk_test_") ? key : null;
}
