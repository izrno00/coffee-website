/**
 * All money math (Tech.md 6). Pure functions on integer cents, so the cart,
 * the product page and (later) the Stripe checkout route agree to the cent.
 */

export const toCents = (dollars: number) => Math.round(dollars * 100);

export const lineTotalCents = (unitPrice: number, quantity: number) =>
  toCents(unitPrice) * quantity;

export const subtotalCents = (lines: { unitPrice: number; quantity: number }[]) =>
  lines.reduce((sum, line) => sum + lineTotalCents(line.unitPrice, line.quantity), 0);

/**
 * Standard shipping is free when the subtotal reaches the threshold (at or
 * over, in every region). Express is never free. Shared by the cart, the
 * Stripe checkout and Mila's shipping quote.
 */
export const isFreeStandardShipping = (subtotalCents: number, thresholdDollars: number) =>
  subtotalCents >= toCents(thresholdDollars);

/** Cents still needed for free shipping (0 once the threshold is reached). */
export const centsToFreeShipping = (subtotal: number, threshold: number) =>
  Math.max(0, toCents(threshold) - subtotal);

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** "$19.00" from cents (UI-rules A11). */
export const formatCents = (cents: number) => usd.format(cents / 100);
