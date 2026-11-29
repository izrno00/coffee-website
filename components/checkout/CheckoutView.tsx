"use client";

import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { createCheckoutSession } from "@/app/checkout/actions";
import { useCart } from "@/components/cart/CartProvider";
import { Button, ButtonLink } from "@/components/ui/Button";
import { AlertIcon, BagIcon, SpinnerIcon } from "@/components/ui/icons";
import { TestModeNotice } from "./TestModeNotice";

let stripePromise: Promise<Stripe | null> | undefined;
const getStripePromise = (key: string) => (stripePromise ??= loadStripe(key));

const subscribeNothing = () => () => {};

type SessionState =
  | { status: "loading" }
  | { status: "ready"; clientSecret: string }
  | { status: "error" }
  | { status: "empty" };

/**
 * `/checkout` (PRD 3.3): the browser cart becomes an embedded Stripe Checkout
 * Session (prices are set on the server), shown under the test-mode notice.
 */
export function CheckoutView({ publishableKey }: { publishableKey: string | null }) {
  // The cart lives in localStorage, so wait for the browser before deciding.
  const hydrated = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const { items } = useCart();

  if (!publishableKey) {
    return (
      <CheckoutMessage
        icon={<AlertIcon className="size-8" />}
        title="Checkout isn't set up yet"
        text="The Stripe test keys are missing, so payments can't start. Please try again later."
      />
    );
  }
  if (!hydrated) return <CheckoutLoading />;
  if (items.length === 0) return <EmptyCheckout />;

  return (
    <StripeCheckout
      publishableKey={publishableKey}
      lines={items.map((item) => ({ slug: item.product.slug, quantity: item.quantity }))}
    />
  );
}

function StripeCheckout({
  publishableKey,
  lines,
}: {
  publishableKey: string;
  lines: { slug: string; quantity: number }[];
}) {
  const [session, setSession] = useState<SessionState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  // The session is created from the cart as it was when checkout opened.
  const [startLines] = useState(lines);

  useEffect(() => {
    let cancelled = false;
    createCheckoutSession(startLines)
      .then((result) => {
        if (cancelled) return;
        if (result.ok) setSession({ status: "ready", clientSecret: result.clientSecret });
        else setSession({ status: result.reason === "empty" ? "empty" : "error" });
      })
      .catch(() => {
        if (!cancelled) setSession({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [startLines, attempt]);

  if (session.status === "empty") return <EmptyCheckout />;

  return (
    <div className="flex flex-col gap-6">
      <TestModeNotice />

      {session.status === "error" && (
        <div role="alert" className="flex flex-col items-center gap-4 rounded-card bg-surface px-6 py-12 text-center">
          <AlertIcon className="size-8 text-error" />
          <div>
            <h2 className="text-h4-compact font-semibold">We couldn&apos;t start checkout</h2>
            <p className="mt-1 text-body text-ink-warm-muted">
              Something went wrong on our side. Your cart is safe, so please try again.
            </p>
          </div>
          <Button
            onClick={() => {
              setSession({ status: "loading" });
              setAttempt((value) => value + 1);
            }}
          >
            Try again
          </Button>
        </div>
      )}

      {session.status === "loading" && <CheckoutLoading />}

      {session.status === "ready" && (
        <div className="overflow-hidden rounded-card bg-surface py-2 sm:py-6">
          <EmbeddedCheckoutProvider
            key={session.clientSecret}
            stripe={getStripePromise(publishableKey)}
            options={{ clientSecret: session.clientSecret }}
          >
            <EmbeddedCheckout />
          </EmbeddedCheckoutProvider>
        </div>
      )}
    </div>
  );
}

function CheckoutLoading() {
  return (
    <div
      role="status"
      className="flex min-h-80 items-center justify-center gap-3 rounded-card bg-surface text-body text-ink-warm-muted"
    >
      <SpinnerIcon className="size-5 animate-spin" />
      Preparing secure checkout…
    </div>
  );
}

function EmptyCheckout() {
  return (
    <CheckoutMessage
      icon={<BagIcon className="size-8" />}
      title="Your cart is empty"
      text="Add a coffee or two, then come back here to check out."
      action={<ButtonLink href="/shop">Browse all coffee</ButtonLink>}
    />
  );
}

function CheckoutMessage({
  icon,
  title,
  text,
  action,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-card bg-surface px-6 py-16 text-center">
      <span className="grid size-18 place-items-center rounded-full bg-background">{icon}</span>
      <h2 className="mt-6 text-h4-compact font-semibold sm:text-h4">{title}</h2>
      <p className="mt-2 max-w-96 text-body text-ink-warm-muted">{text}</p>
      {action && <div className="mt-8">{action}</div>}
    </div>
  );
}
