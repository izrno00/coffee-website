# Shipping and policies

<!-- Every number here comes from config.json through placeholders. Don't type numbers that live in the config. -->

## Roasting and dispatch

- We roast on {{policies.roastDays | list}}. Orders placed by {{policies.orderCutoff}} go into that roast.
- Every bag ships within 48 hours of roasting. So an order leaves us 1 to 6 days after it's placed, depending on the day.
- We ship from Portland, Oregon, Monday to Friday. No weekend dispatch.

## Shipping regions, prices and delivery times

We ship to the US, Canada, the UK and all 27 EU countries. Nowhere else for now.

| Option | Price | US | Canada | UK | EU |
|---|---|---|---|---|---|
| Standard | {{checkout.shipping.standard.price | money}}, free from {{shop.freeShippingThreshold | money}} | {{checkout.deliveryEstimates.US.standard | range}} | {{checkout.deliveryEstimates.CA.standard | range}} | {{checkout.deliveryEstimates.GB.standard | range}} | {{checkout.deliveryEstimates.EU.standard | range}} |
| Express | {{checkout.shipping.express.price | money}}, never free | {{checkout.deliveryEstimates.US.express | range}} | {{checkout.deliveryEstimates.CA.express | range}} | {{checkout.deliveryEstimates.GB.express | range}} | {{checkout.deliveryEstimates.EU.express | range}} |

- Delivery times are business days after dispatch and are estimates, not guarantees.
- **Free standard shipping** on orders of {{shop.freeShippingThreshold | money}} or more in every region. The cart subtotal before any promo code counts. One flat price per order, however many bags.
- Up to {{shop.maxQuantityPerLine}} bags of each coffee per order. For more, ask about wholesale.
- **Customs:** prices don't include import duties or taxes. Orders to Canada, the UK and the EU may be charged these by the carrier on delivery.
- Tracking: a tracking link is emailed when the order ships.

## Payment and checkout

- Major credit and debit cards, paid securely through Stripe. No PayPal, Apple Pay, Google Pay, bank transfer or cash on delivery.
- All prices are in USD; your bank converts if needed.
- Promo code {{checkout.promoCode.code}} gives {{checkout.promoCode.percentOff}}% off in the checkout (a test code in this demo). Share it only when someone asks about discounts. One code per order.

## Order changes and cancellation

- Email us to change or cancel an order any time before the roast cut-off. Once it's roasted, it can't be canceled, but the returns policy below still applies.
- {{bot.name}} can't look up, change or cancel orders, or take payments. The team can, by email.

## Freshness guarantee

If your coffee arrives stale or you just don't enjoy it, tell us within {{policies.returnWindowDays}} days of delivery and we'll replace it or refund it, one bag per order.

## Damaged, lost or wrong orders

Email us within {{policies.damagedReportDays}} days of delivery with your order number and a photo. We send the right coffee at no cost, or refund it, whichever you prefer. If tracking shows no movement for 10 business days, we treat the parcel as lost and do the same.

## Returns

Unopened bags can be returned within {{policies.returnWindowDays}} days of delivery for a full refund of the coffee. Email us first. Return shipping is paid by the customer, unless the mistake was ours. Refunds go back to the original card within 5 to 10 business days.

## Wholesale

- For cafés, restaurants and offices. Coffee in 1 kg bags, minimum order {{policies.wholesaleMinimumKg}} kg.
- Prices on request. Tell us what you need and roughly how much you go through each month.
- Inquire through {{bot.name}} (she takes your details for the team) or the Contact form.

## Gifts

- No gift wrap or gift cards.
- Gift notes, custom orders and company gifts: ask the team through {{bot.name}} or the Contact form.

## Contact

- Email {{business.contact.email}}, or the Contact form. We reply {{business.contact.responseTime}}.
- No phone line. For a callback, leave your details with {{bot.name}}.
