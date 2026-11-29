// One-off Stripe test-mode setup: creates the promo code from config.json
// (checkout.promoCode) if it doesn't exist yet. Safe to run more than once.
//
//   node --env-file=.env.local scripts/stripe-setup.mjs
//
// Test keys only: the script refuses to run with a live key.

import fs from "node:fs";
import path from "node:path";
import Stripe from "stripe";

const key = process.env.STRIPE_SECRET_KEY;
if (!key?.startsWith("sk_test_")) {
  console.error("STRIPE_SECRET_KEY must be set to a test key (sk_test_…).");
  process.exit(1);
}

const businessId = process.env.BUSINESS_ID ?? "brew-and-bean";
const config = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "business", businessId, "config.json"), "utf-8"),
);
const { code, percentOff } = config.checkout.promoCode;

const stripe = new Stripe(key);

const existing = await stripe.promotionCodes.list({ code, active: true, limit: 1 });
if (existing.data.length > 0) {
  console.log(`Promo code ${code} already exists (${existing.data[0].id}). Nothing to do.`);
  process.exit(0);
}

const coupon = await stripe.coupons.create({
  name: `${percentOff}% off`,
  percent_off: percentOff,
  duration: "once",
});
const promotionCode = await stripe.promotionCodes.create({
  promotion: { type: "coupon", coupon: coupon.id },
  code,
});

console.log(`Created promo code ${code} (${promotionCode.id}) for coupon ${coupon.id}: ${percentOff}% off.`);
