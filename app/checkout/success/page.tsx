import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import type Stripe from "stripe";
import { ClearCartOnMount } from "@/components/checkout/ClearCartOnMount";
import { Container } from "@/components/layout/Container";
import { ButtonLink } from "@/components/ui/Button";
import { AlertIcon, CheckIcon, SpinnerIcon } from "@/components/ui/icons";
import { formatCents } from "@/lib/pricing";
import { getStripe } from "@/lib/stripe";

export const metadata: Metadata = {
  title: "Order confirmed | Brew & Bean",
};

/**
 * Stripe returns here after payment with `?session_id=…` (PRD 3.3). The order
 * is read from Stripe on the server; nothing is stored or emailed.
 */
export default function CheckoutSuccessPage({ searchParams }: PageProps<"/checkout/success">) {
  return (
    <Container>
      <div className="mx-auto max-w-180">
        <Suspense fallback={<OrderLoading />}>
          <Order searchParams={searchParams} />
        </Suspense>
      </div>
    </Container>
  );
}

async function Order({ searchParams }: Pick<PageProps<"/checkout/success">, "searchParams">) {
  const { session_id: sessionId } = await searchParams;
  // The order is fetched from Stripe per request, never prerendered.
  await connection();
  const session = typeof sessionId === "string" ? await getSession(sessionId) : null;

  if (!session) {
    return (
      <Message
        title="We couldn't find that order"
        text="The link may be incomplete or out of date. If you just paid, check that you used the link from checkout."
      />
    );
  }

  if (session.status !== "complete") {
    return (
      <Message
        title="This order isn't finished yet"
        text="The payment wasn't completed, so nothing was charged. Your cart is still saved."
        action={<ButtonLink href="/checkout">Back to checkout</ButtonLink>}
      />
    );
  }

  const shipping = session.collected_information?.shipping_details;
  const email = session.customer_details?.email;
  const name = shipping?.name ?? session.customer_details?.name ?? "";
  const firstName = name.split(" ")[0];
  const rate = session.shipping_cost?.shipping_rate;
  const shippingLabel = (rate && typeof rate !== "string" && rate.display_name) || "Shipping";
  const lines = session.line_items?.data ?? [];
  const discount = session.total_details?.amount_discount ?? 0;

  return (
    <div className="rounded-card bg-surface p-6 sm:p-10">
      <ClearCartOnMount />

      <div className="text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-accent text-on-inverse">
          <CheckIcon className="size-7" />
        </span>
        <h1 className="mt-6 text-h2-compact font-semibold text-balance sm:text-h2">
          {firstName ? `Thanks, ${firstName}! Your order is confirmed.` : "Thanks! Your order is confirmed."}
        </h1>
        <p className="mt-3 text-body text-ink-warm-muted">
          Order <strong className="font-semibold text-ink-warm">{orderNumber(session)}</strong>.
          Roasted to order, ships within 48 hours.
        </p>
      </div>

      <h2 className="mt-10 text-small font-semibold">Your order</h2>
      <ul className="mt-2 divide-y divide-border-subtle border-y border-border-subtle">
        {lines.map((line) => (
          <li key={line.id} className="flex items-baseline justify-between gap-4 py-3">
            <span className="text-body">
              {line.description} <span className="text-ink-warm-muted">× {line.quantity}</span>
            </span>
            <span className="text-body font-semibold tabular-nums">{formatCents(line.amount_subtotal)}</span>
          </li>
        ))}
      </ul>

      <dl className="mt-4 flex flex-col gap-1 text-body">
        <Row label="Subtotal" value={formatCents(session.amount_subtotal ?? 0)} />
        {discount > 0 && <Row label="Discount" value={`−${formatCents(discount)}`} />}
        <Row
          label={shippingLabel}
          value={session.shipping_cost?.amount_total ? formatCents(session.shipping_cost.amount_total) : "Free"}
        />
        <div className="mt-2 flex items-center justify-between gap-4 border-t border-border-subtle pt-3">
          <dt className="font-bold">Total paid</dt>
          <dd className="text-h4-compact font-semibold tabular-nums">{formatCents(session.amount_total ?? 0)}</dd>
        </div>
      </dl>

      <div className="mt-10 grid gap-6 sm:grid-cols-2">
        {shipping && (
          <div>
            <h2 className="text-small font-semibold">Shipping to</h2>
            <address className="mt-1 text-small not-italic text-ink-warm-muted">
              {formatAddress(shipping).map((part) => (
                <span key={part} className="block">
                  {part}
                </span>
              ))}
            </address>
          </div>
        )}
        {email && (
          <div>
            <h2 className="text-small font-semibold">Contact</h2>
            <p className="mt-1 text-small break-words text-ink-warm-muted">{email}</p>
          </div>
        )}
      </div>

      <div className="mt-10 flex justify-center">
        <ButtonLink href="/shop">Continue shopping</ButtonLink>
      </div>
    </div>
  );
}

async function getSession(id: string) {
  const stripe = getStripe();
  if (!stripe || !/^cs_test_[A-Za-z0-9]+$/.test(id)) return null;
  try {
    return await stripe.checkout.sessions.retrieve(id, {
      expand: ["line_items", "shipping_cost.shipping_rate"],
    });
  } catch {
    return null;
  }
}

/** A short, readable order number from the payment, e.g. "BB-4F7K2Q". */
function orderNumber(session: Stripe.Checkout.Session) {
  const payment = session.payment_intent;
  const id = typeof payment === "string" ? payment : (payment?.id ?? session.id);
  return `BB-${id.slice(-6).toUpperCase()}`;
}

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

function formatAddress({ name, address }: { name: string; address: Stripe.Address }) {
  const cityLine = [address.city, address.state, address.postal_code].filter(Boolean).join(", ");
  return [
    name,
    address.line1,
    address.line2,
    cityLine,
    address.country ? regionNames.of(address.country) : null,
  ].filter((part): part is string => Boolean(part));
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-ink-warm-muted">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

function OrderLoading() {
  return (
    <div
      role="status"
      className="flex min-h-80 items-center justify-center gap-3 rounded-card bg-surface text-body text-ink-warm-muted"
    >
      <SpinnerIcon className="size-5 animate-spin" />
      Loading your order…
    </div>
  );
}

function Message({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-card bg-surface px-6 py-16 text-center">
      <span className="grid size-18 place-items-center rounded-full bg-background">
        <AlertIcon className="size-8" />
      </span>
      <h1 className="mt-6 text-h4-compact font-semibold sm:text-h4">{title}</h1>
      <p className="mt-2 max-w-110 text-body text-ink-warm-muted">{text}</p>
      <div className="mt-8">{action ?? <ButtonLink href="/shop">Browse all coffee</ButtonLink>}</div>
    </div>
  );
}
