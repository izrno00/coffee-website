import type { Metadata } from "next";
import { CheckoutView } from "@/components/checkout/CheckoutView";
import { Container } from "@/components/layout/Container";
import { getPublishableKey } from "@/lib/stripe";

export const metadata: Metadata = {
  title: "Checkout | Brew & Bean",
};

/** Checkout (PRD 3.3): Stripe's embedded form in test mode, under our own title. */
export default function CheckoutPage() {
  return (
    <Container>
      <div className="mx-auto max-w-240">
        <p className="text-eyebrow font-medium uppercase">Checkout</p>
        <h1 className="mt-1 text-h2-compact font-semibold sm:text-h2">Almost yours</h1>
        <p className="mt-2 text-body text-ink-warm-muted">
          Secure payment by Stripe. Your coffee is roasted to order and ships within 48 hours.
        </p>
        <div className="mt-8">
          <CheckoutView publishableKey={getPublishableKey()} />
        </div>
      </div>
    </Container>
  );
}
