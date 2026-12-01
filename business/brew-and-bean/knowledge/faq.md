# FAQ

<!-- Format: "## Question?", a short answer, then optional comment lines for quick answers mode (C6). Answers can use placeholders.
  match: keywords that point to this entry.
  quick: the answer as Mila says it in quick answers mode, where the normal answer talks about her in the third person.
  cards: product slugs shown as cards with the answer.
  offer-team: adds the "send a message to the team" chip.
  Comments never reach Mila's AI knowledge. -->

## Where is my order?
{{bot.name}} can't see orders. Your tracking link is in the shipping email. If it hasn't arrived, email {{business.contact.email}} with your order number and we'll check. We reply {{business.contact.responseTime}}.
<!-- match: order status, where is my order, tracking, track, parcel, delivery status, order arrived, arrived yet, still waiting -->
<!-- quick: I can't see orders, I'm afraid. Your tracking link is in the shipping email. If it hasn't arrived, email {{business.contact.email}} with your order number and the team will check. They reply {{business.contact.responseTime}}. -->

## How much is shipping?
Standard shipping is {{checkout.shipping.standard.price | money}} and free on orders of {{shop.freeShippingThreshold | money}} or more. Express is {{checkout.shipping.express.price | money}}. Same prices in every region.
<!-- match: shipping cost, shipping price, how much shipping, delivery cost, postage -->

## Do you offer free shipping?
Yes: standard shipping is free on orders of {{shop.freeShippingThreshold | money}} or more, in every region. Express is never free.
<!-- match: free shipping, free delivery, threshold -->

## How long does delivery take?
In the US, standard takes {{checkout.deliveryEstimates.US.standard | range}} business days after dispatch and express {{checkout.deliveryEstimates.US.express | range}}. Canada, the UK and the EU take a little longer. Orders leave us within 48 hours of roasting.
<!-- match: delivery time, how long, shipping time, when will it arrive, arrive -->

## Which countries do you ship to?
The US, Canada, the UK and all 27 EU countries. Nowhere else for now.
<!-- match: countries, which countries, international, internationally, worldwide, overseas, abroad -->

## Will I pay customs or import fees?
Possibly, outside the US. Our prices don't include import duties or taxes, and the carrier may charge them on delivery in Canada, the UK and the EU.
<!-- match: customs, duties, import tax, vat, fees -->

## When do you roast?
We roast on {{policies.roastDays | list}}. Orders placed by {{policies.orderCutoff}} go into that roast, and every bag ships within 48 hours of roasting.
<!-- match: roast day, roast schedule, when do you roast, cut-off, cutoff, fresh -->

## Do you sell subscriptions?
No, we don't do subscriptions. Every order is a one-time purchase, so you can reorder whenever you run low.
<!-- match: subscription, subscribe, recurring, monthly, auto-ship -->

## Do you have any discounts or promo codes?
Yes: {{checkout.promoCode.code}} gives {{checkout.promoCode.percentOff}}% off at checkout. It's a test code in this demo store, and there's one code per order.
<!-- match: discount, promo, coupon, code, voucher, sale, cheaper -->

## Can I buy ground coffee?
We sell whole beans only, so every cup is as fresh as possible. Tell {{bot.name}} your brewer and she'll tell you how fine to grind.
<!-- match: ground, ground coffee, pre-ground, preground, already ground, grind it for me, grind for me, whole bean -->
<!-- quick: We sell whole beans only, so every cup is as fresh as possible. Ask me how to brew with your method and I'll tell you how fine to grind. -->

## Which coffee should I choose?
Tell {{bot.name}} how you drink it (black or with milk) and how you brew it, and she'll pick one to three for you. Not sure? 1906 and Oruro are easy everyday favorites.
<!-- match: recommend, which coffee, choose, best coffee, suggestion, help me pick -->
<!-- quick: Tell me how you drink it (black or with milk) and how you brew it, and I'll suggest a coffee or two. Not sure? 1906 and Oruro are easy everyday favorites. -->
<!-- cards: 1906, oruro -->

## Which coffee is best with milk?
Ipanema is our go-to for lattes and cappuccinos. Antigua Volcán, Doi Chang and Varadero also stand up well to milk.
<!-- match: milk, latte, cappuccino, flat white -->
<!-- cards: ipanema, antigua-volcan -->

## Do you have decaf?
Yes, Decaf Swiss Water from Huila, Colombia. It's 99.9% caffeine-free, decaffeinated with water instead of chemicals, and smooth black or with milk.
<!-- match: decaf, decaffeinated, caffeine free, without caffeine, zero caffeine -->
<!-- cards: decaf-swiss-water -->

## Which coffee is strongest?
Varadero and Sumatra Mandheling are our boldest dark roasts with the highest caffeine ratings. How strong a cup tastes depends mostly on how much coffee you use.
<!-- match: strongest, strong, most caffeine, bold, intense -->
<!-- cards: varadero, sumatra-mandheling -->

## How should I store my coffee?
Airtight, cool and dark, not in the fridge. Best within 2 to 6 weeks of the roast date, and grind just before brewing.
<!-- match: store, storage, keep fresh, fridge, freeze, shelf life -->

## Is your packaging recyclable?
Even better: our bags and labels are 100% compostable. They're made from plant-based film and kraft paper, with no harmful inks, coatings or plastics.
<!-- match: packaging, compostable, recyclable, eco, plastic, sustainable -->

## Can I return my coffee?
Unopened bags can be returned within {{policies.returnWindowDays}} days of delivery for a full refund. Email us first. If you opened it and don't like it, our freshness guarantee covers one bag per order.
<!-- match: return, refund, money back, send back -->

## What if my order arrives damaged or wrong?
Email {{business.contact.email}} within {{policies.damagedReportDays}} days with your order number and a photo, and we'll send the right coffee or refund it at no cost.
<!-- match: damaged, broken, wrong order, missing, wrong item -->

## Can I change or cancel my order?
Yes, by email, until the roast cut-off. After roasting it can't be canceled, but our returns policy still applies.
<!-- match: cancel, change order, edit order, modify -->

## Which payment methods do you accept?
Major credit and debit cards, through Stripe. No PayPal, Apple Pay, Google Pay or bank transfer.
<!-- match: payment, pay, paypal, apple pay, credit card, card -->

## Do you sell wholesale?
Yes, to cafés, restaurants and offices: 1 kg bags, minimum {{policies.wholesaleMinimumKg}} kg per order, prices on request. Leave your details with {{bot.name}} or use the Contact form and the team will get back to you.
<!-- match: wholesale, cafe, café, office, bulk, business, restaurant -->
<!-- quick: Yes, to cafés, restaurants and offices: 1 kg bags, minimum {{policies.wholesaleMinimumKg}} kg per order, prices on request. -->

## Do you do gifts or gift cards?
No gift wrap or gift cards, but a bag of coffee makes a lovely gift. For gift notes, custom orders or company gifts, leave your details with {{bot.name}} and the team will help.
<!-- match: gift, gift card, present, wrap, corporate gift -->
<!-- quick: No gift wrap or gift cards, but a bag of coffee makes a lovely gift. For gift notes, custom orders or company gifts, send the team a message and they'll help. -->
<!-- offer-team -->

## Do you sell coffee machines or grinders?
No, we sell coffee only. {{bot.name}} is happy to help you get the best out of the gear you have.
<!-- match: machine, grinder, equipment, espresso machine, coffee machine, gear, kettle -->
<!-- quick: No, we sell coffee only. I'm happy to help you get the best out of the gear you have. If you have a question for the team, send them a message. -->
<!-- offer-team -->

## Do you have a shop or café I can visit?
No, we're online only. We roast in {{business.location}}, but there's no shop, café, tasting or tour.
<!-- match: visit, shop, cafe, café, store location, address, tour -->

## How can I contact you?
Email {{business.contact.email}} or use the Contact form. We reply {{business.contact.responseTime}}. There's no phone line, but {{bot.name}} can take your details for a callback.
<!-- match: contact, email, email address, phone, phone number, call, talk to a human, speak to someone -->
<!-- quick: Email {{business.contact.email}} or use the [Contact page](/contact). We reply {{business.contact.responseTime}}. There's no phone line, but you can send the team a message from here and ask for a callback. -->
<!-- offer-team -->

## Is the coffee organic or fair trade?
We buy from small farms and cooperatives, direct trade where we can, and pay more for better beans. Our coffees aren't sold as certified organic or Fairtrade.
<!-- match: organic, fair trade, fairtrade, ethical, certified -->

## Does your coffee contain allergens?
Our bags contain only roasted coffee beans, with no flavorings or additives. Flavor notes like hazelnut describe the taste, not ingredients, and our roastery handles only coffee. If you have a serious allergy, please check with your doctor.
<!-- match: allergy, allergen, gluten, nuts, dairy, vegan, ingredients -->

## Is coffee safe during pregnancy?
Many health bodies suggest keeping caffeine to about 200 mg a day during pregnancy, roughly one or two cups of brewed coffee. {{bot.name}} isn't qualified to give health advice, so please check with your doctor or midwife. Our Decaf Swiss Water is 99.9% caffeine-free.
<!-- match: pregnant, pregnancy, breastfeeding, nursing, expecting, midwife -->
<!-- quick: Many health bodies suggest keeping caffeine to about 200 mg a day during pregnancy, roughly one or two cups of brewed coffee. I'm not qualified to give health advice, though, so please check with your doctor or midwife. Our Decaf Swiss Water is 99.9% caffeine-free. -->
<!-- cards: decaf-swiss-water -->

## Are you a bot?
Yes, {{bot.name}} is an AI assistant for {{business.name}}. She can answer questions about our coffee, brewing and shipping, and pass anything else on to the team.
<!-- match: bot, robot, ai, human, real person, are you real -->
<!-- quick: Yes, I'm {{bot.name}}, an AI assistant for {{business.name}}. I can answer questions about our coffee, brewing and shipping, and pass anything else on to the team. -->

## Is this a real store?
{{business.name}} is a demo store, built to show the website and {{bot.name}}. Checkout runs in Stripe test mode, so no real payment is taken and no coffee ships. Messages sent through the site aren't delivered to a real team either.
<!-- match: real store, is this real, scam, legit, fake, demo -->
<!-- quick: {{business.name}} is a demo store, built to show the website and me. Checkout runs in Stripe test mode, so no real payment is taken and no coffee ships. Messages sent through the site aren't delivered to a real team either. -->

## How do you compare with other coffee brands?
We'd rather not compare ourselves with other brands. We're happy to tell you what makes our coffee special: small batches roasted to order, rare single origins and fully compostable bags.
<!-- match: competitor, competitors, compare, starbucks, other brands, versus -->

## Can you look up my account or past orders?
There are no accounts on our site, and {{bot.name}} can't see orders. Email us with your order number and the team will help.
<!-- match: account, login, sign in, past orders, order history, password -->
<!-- quick: There are no accounts on our site, and I can't see orders. Email {{business.contact.email}} with your order number and the team will help. -->

## Is your coffee Arabica?
Yes, all 12 of our coffees are 100% Arabica and single origin, one from each of 12 countries.
<!-- match: arabica, robusta, blend, single origin -->

## How much coffee is in a bag?
Every bag holds 250 g of whole beans, enough for about 15 to 17 cups.
<!-- match: bag size, how much coffee, grams, weight, how many cups -->
