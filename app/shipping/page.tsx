import type { Metadata } from "next";
import { HashLink } from "@/components/ui/HashLink";
import {
  PolicyCard,
  PolicyIntro,
  PolicyList,
  PolicySection,
  policyLinkClass,
} from "@/components/policy/PolicyLayout";
import { DELIVERY_REGIONS, getConfig, type DeliveryRegion } from "@/lib/business/config";
import { formatDayRange, formatList, formatPrice } from "@/lib/business/format";

export const metadata: Metadata = {
  title: "Shipping & returns",
  description: `Shipping prices, delivery times, our roast schedule, freshness guarantee and returns. Free standard shipping on orders of $${getConfig().shop.freeShippingThreshold} or more.`,
};

const REGION_NAMES: Record<DeliveryRegion, string> = {
  US: "United States",
  CA: "Canada",
  GB: "United Kingdom",
  EU: "European Union (all 27 countries)",
};

/**
 * Shipping & returns (PRD 8.4, Chat-roadmap C1). Every number comes from
 * `config.json`, the same values the cart, the Stripe checkout and Mila use.
 */
export default function ShippingPage() {
  const { business, shop, checkout, policies } = getConfig();
  const { standard, express } = checkout.shipping;
  const threshold = formatPrice(shop.freeShippingThreshold);
  const email = business.contact.email;

  return (
    <main id="main" className="flex-1 bg-background text-ink-warm">
      <PolicyIntro id="shipping-title" eyebrow="Help" title="Shipping & returns">
        <p>
          Every bag is roasted to order in Portland and ships within 48 hours of roasting. We ship
          to the US, Canada, the UK and the EU.
        </p>
        <p>Here&apos;s what it costs, how long it takes and what happens if something goes wrong.</p>
      </PolicyIntro>

      <PolicyCard label="Shipping and returns details">
        <PolicySection id="rates" title="Prices and delivery times">
          <PolicyList>
            <li>
              <strong className="font-semibold text-ink-warm">Standard:</strong>{" "}
              {formatPrice(standard.price)}, free on orders of {threshold} or more.
            </li>
            <li>
              <strong className="font-semibold text-ink-warm">Express:</strong>{" "}
              {formatPrice(express.price)}.
            </li>
          </PolicyList>
          <p>One flat price per order, in every region, however many bags you order.</p>

          <table className="mt-2 w-full border-collapse text-left">
            <caption className="pb-3 text-left text-small text-ink-warm-muted">
              Delivery time in business days after your order ships. Estimates, not guarantees.
            </caption>
            <thead>
              <tr className="border-b border-border text-ink-warm">
                <th scope="col" className="py-3 pr-4 font-semibold">
                  Region
                </th>
                <th scope="col" className="py-3 pr-4 font-semibold">
                  Standard
                </th>
                <th scope="col" className="py-3 font-semibold">
                  Express
                </th>
              </tr>
            </thead>
            <tbody>
              {DELIVERY_REGIONS.map((region) => {
                const estimate = checkout.deliveryEstimates[region];
                return (
                  <tr key={region} className="border-b border-border last:border-b-0">
                    <th scope="row" className="py-3 pr-4 font-normal">
                      {REGION_NAMES[region]}
                    </th>
                    <td className="py-3 pr-4 whitespace-nowrap tabular-nums">{formatDayRange(estimate.standard)} days</td>
                    <td className="py-3 whitespace-nowrap tabular-nums">{formatDayRange(estimate.express)} days</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </PolicySection>

        <PolicySection id="roasting" title="Roasting and dispatch">
          <p>
            We roast on {formatList(policies.roastDays)}. Orders placed by {policies.orderCutoff}{" "}
            go into that roast, and every bag ships within 48 hours of roasting. We dispatch Monday to
            Friday and email a tracking link when your order is on its way.
          </p>
          <p>
            Up to {shop.maxQuantityPerLine} bags of each coffee fit in one order. Need more? Ask us
            about wholesale.
          </p>
        </PolicySection>

        <PolicySection id="customs" title="Customs and duties">
          <p>
            Our prices don&apos;t include import duties or taxes. Orders to Canada, the UK and the
            EU may be charged these by the carrier on delivery.
          </p>
        </PolicySection>

        <PolicySection id="freshness" title="Freshness guarantee">
          <p>
            If your coffee arrives stale, or you simply don&apos;t enjoy it, tell us within{" "}
            {policies.returnWindowDays} days of delivery and we&apos;ll replace it or refund it, one
            bag per order.
          </p>
        </PolicySection>

        <PolicySection id="damaged" title="Damaged, lost or wrong orders">
          <p>
            Email us within {policies.damagedReportDays} days of delivery with your order number and
            a photo. We&apos;ll send the right coffee at no cost or refund it, whichever you prefer.
          </p>
          <p>
            If tracking shows no movement for 10 business days, we treat the parcel as lost and do
            the same.
          </p>
        </PolicySection>

        <PolicySection id="returns" title="Returns">
          <p>
            Unopened bags can be returned within {policies.returnWindowDays} days of delivery for a
            full refund of the coffee. Please email us first. Return shipping is on you, unless the
            mistake was ours. Refunds reach your card within 5 to 10 business days.
          </p>
        </PolicySection>

        <PolicySection id="changes" title="Changing or canceling an order">
          <p>
            Email us any time before the roast cut-off to change or cancel your order. Once
            it&apos;s roasted it can&apos;t be canceled, but the returns policy above still applies.
          </p>
        </PolicySection>

        <PolicySection id="questions" title="Questions?">
          <p>
            Email{" "}
            <a href={`mailto:${email}`} className={`${policyLinkClass} break-all`}>
              {email}
            </a>{" "}
            or use our{" "}
            <HashLink href="/contact" className={policyLinkClass}>
              Contact page
            </HashLink>
            . We reply {business.contact.responseTime}.
          </p>
        </PolicySection>
      </PolicyCard>
    </main>
  );
}
