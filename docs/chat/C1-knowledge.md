# C1: Knowledge base and business config

> Roadmap: [../Chat-roadmap.md](../Chat-roadmap.md) · Needs: nothing · Next: C2

## Goal

Put everything Mila knows into `business/brew-and-bean/`: structured settings in `config.json` and dense Markdown knowledge. It must agree with every fact the website already states, and the owner must approve it. In the same milestone:
- remove the subscription contradiction,
- turn the hard-coded business details into config,
- build the two missing policy pages (`/shipping`, `/privacy`).

## Read first

- PRD sections 2 (the business), 3.3 (cart and checkout facts), 4 (Mila), 5 (configurability), 8 (knowledge requirements), 12 (open items).
- Tech section 4 (business configuration) and 7.5 (what the prompt is built from).
- All 12 files in `business/brew-and-bean/products/` and the current `config.json`.
- Pages that state store facts, which the knowledge must not contradict:
  - `app/about/page.tsx` and the components it uses
  - `components/home/` (Why Brew & Bean, Packaging, Recipe, Testimonials)
  - `app/shop/page.tsx`
  - `components/checkout/CheckoutView.tsx`
  - `app/contact/page.tsx`
- Next docs: `01-app/01-getting-started/` (layouts and pages, metadata), plus the cache-components notes in `08-caching.md` if you touch data loading.

## Scope and files

### 1. `config.json` and its schema
Extend the zod schema in `lib/business/config.ts`. An invalid config must still fail the build with a readable `z.prettifyError`. New sections, with starting values for the owner to review:

| Section | Contents |
|---|---|
| `business` | `name` "Brew & Bean", `tagline`, `description`, `location` "Portland, Oregon, USA", `contact { email: "hello@brewandbean.example", responseTime: "within 1 business day" }` |
| `bot` | `name` "Mila", `avatar` "/brand/mila.svg"<br>`status { ai, fallback }`, e.g. "Usually replies instantly" / "Quick answers mode"<br>`greetings { default, shop, product }`, where `product` contains `{product}`<br>`welcome`, `starters` (3 or 4), `footnote` "Mila is an AI assistant. She can make mistakes."<br>`messages { error, offline, rateLimited, sessionCap, verifyFailed, refusal, fallbackIntro }` |
| `theme` | `botAccent` (default = the site accent `#45643D`) |
| `chat` | `model` "claude-sonnet-5-5", `effort` "low", `maxTokens` 2048, `maxToolIterations` 3<br>`maxMessageChars` 500, `maxUserMessagesPerSession` 20, `historyLimit` 40<br>`greetingDelayMs` 5000, `persistenceHours` 24, `requestTimeoutMs` 30000<br>`limits { ipBurstPerMinute: 8, ipPerDay: 40, globalPerDay: 150 }`<br>`budget { dailyUsd: 0.5, monthlyUsd: 4.5 }`<br>`pricing { inputPerMTok: 2, outputPerMTok: 10, cacheWritePerMTok: 2.5, cacheReadPerMTok: 0.1 }` |
| `leads` | `types: [{ id, label }]` for `wholesale`, `custom-or-gift`, `callback`, `unanswered-question`, `other`. The ids must equal `LeadType` in `lib/leads.ts` (validate with a zod enum) |
| `checkout.deliveryEstimates` | business-day ranges per region `US`, `CA`, `GB`, `EU`, each `{ standard: [min, max], express: [min, max] }`. The loader throws if a range falls outside `checkout.shipping.*.minBusinessDays/maxBusinessDays` |

Also add `getChatWidgetProps()`, which returns only what the browser needs (bot copy, theme, the limits the client enforces, lead types). C3 passes it from the layout.

### 2. Knowledge files: `business/brew-and-bean/knowledge/`
Write five files, read in this fixed order:

| File | Contents |
|---|---|
| `brand.md` | Story: May 2016 garage, 2018 east-side roastery, 2019 first direct-trade farm (Guji), Mar 2024 compostable bags. Sourcing, roasting to order, ships within 48 h of roasting, the exact packaging claim (PRD 12), the About figures, and Mila's voice and a few personality details (no named people). **No subscriptions, ever.** |
| `recommendations.md` | Rules for taste, brew method, milk, caffeine, experience level and gifting, mapped to catalogue slugs |
| `brewing.md` | French press, V60, AeroPress, moka pot, espresso, cold brew: grind, ratio, temperature, time. Troubleshooting for sour, bitter, weak and flat. Storage and freshness |
| `shipping-and-policies.md` | Roast schedule (twice a week) and cut-off; regions, prices, free-shipping threshold and delivery estimates; freshness guarantee; damaged or wrong orders; returns; no subscriptions; wholesale minimums and how to inquire; payment methods; order changes and cancellation window; contact and response time |
| `faq.md` | **At least 30** entries, including awkward ones: order status, discounts, allergies, machines, "are you a bot?", competitors, health, "is this a real store?" |

Rules for all knowledge files:
- **Lean:** knowledge plus the catalogue should come to about 10K tokens. Use bullets and tables, no filler.
- **Placeholders:** numbers that live in config are never typed in. Write them as placeholders, e.g. `{{shop.freeShippingThreshold | money}}` or `{{checkout.shipping.express.price | money}}`. The loader fills them in. An unknown path or filter fails the build. Filters: `money` ("$6.95"); without a filter the raw value is used.
- **FAQ format:** each entry is `## Question?`, then a short answer, then an optional `<!-- match: keyword, keyword -->` line. The keywords are for the C6 matcher; HTML comments are stripped from the prompt.
- **No em dashes.**

### 3. Loaders
- **`lib/business/knowledge.ts`** (`import "server-only"`, module-level memo like `config.ts`):
  - `getKnowledge(): string`: the five files in order, placeholders rendered, comments stripped.
  - `getFaqEntries(): { question, answer, keywords }[]`: answers rendered.
  - Malformed FAQ entries throw.
- **`lib/business/products.ts`:**
  - Parse each body into `details: { story, suits, notFor, withMilk }`; a missing line throws.
  - Move the private `parseSuits` out of `components/shop/ProductDetail.tsx` and use `product.details.suits` there.

### 4. Single sources of truth
- `components/contact/contact-info.ts` hard-codes `CONTACT` (business name, email, response time). Move these to `config.business`:
  - Server components read config and pass the values as props.
  - `CONTACT_TOPICS` can stay where it is.
- `app/checkout/actions.ts` hard-codes "Brew & Bean" in `branding_settings.display_name` and `metadata.source`. Read `config.business.name` instead.
- Add `isFreeStandardShipping(subtotalCents, thresholdDollars)` to `lib/pricing.ts` and use it in `actions.ts` (the rule is written inline today, around line 54). C2's shipping quote reuses it.

### 5. Subscription cleanup (owner decision 5a)
- Propose 2 or 3 replacements for Daniel Hayes's quote in `components/home/Testimonials.tsx`. Keep the same length (the current quote is 55 characters) and the same warmth, with no subscription. The owner picks one.
- The "Sep 2021 subscriptions launch" is **not** a store fact. It appears nowhere in the knowledge.

### 6. Policy pages
- **`app/shipping/page.tsx`** ("Shipping & returns") and **`app/privacy/page.tsx`**: server components with the light header. Layout follows the Contact or About style (UI-rules A12 and B6): eyebrow + h1 (display role) + intro, then a milk `radius-card` panel with sections (h2 in the h4 role). Add `metadata` titles. The footer already links to both.
- **Shipping page:** a rates table (Standard and Express, price, free from the threshold, delivery estimate per region), roast schedule and cut-off, freshness guarantee, damaged or wrong orders, returns, contact. Every number comes from config.
- **Privacy page:** describe the chat **as this roadmap builds it**. C8 re-checks it against the real behavior.
  - Chats are sent to an AI provider (Anthropic) to generate replies.
  - The conversation is stored in the visitor's own browser for 24 hours.
  - Server logs keep metadata only (no message text).
  - Rate limiting uses a session cookie and a hashed IP, kept for up to 2 days.
  - Bot protection is by Vercel BotID.
  - The cart lives in localStorage.
  - Payments go through Stripe (test mode, no real charges).
  - Chat leads and the contact form are not emailed in this demo.
  - There are no analytics or ad cookies.
  - Plain language, and no claim that it is legal advice.

### 7. Token check
Add `scripts/count-tokens.mjs` (run with `node --env-file=.env.local scripts/count-tokens.mjs`). It counts the rendered knowledge plus a catalogue rendering with `messages.countTokens` (model from config) and prints the total. Read the `claude-api` skill's `shared/token-counting.md` first.

## Reuse

- The pattern in `lib/business/config.ts` and `products.ts`: synchronous read, zod `safeParse`, `z.prettifyError`, module memo, `server-only`.
- `formatPrice` (`lib/business/format.ts`), `toCents`, `centsToFreeShipping` and `formatCents` (`lib/pricing.ts`).
- Page building blocks: `components/layout/Container.tsx`, `components/ui/Reveal.tsx`, `Eyebrow`/intro patterns from the Contact and About pages, the light header.

## Out of scope

- Any chat code: the prompt builder and tools are C2, the widget is C3.
- Mila's avatar (C3).
- The gym example business (PRD M12).
- Wiring Web3Forms (leads stay in demo mode).

## Done when

- [ ] `config.json` validates. Breaking it on purpose (a bad delivery range, an unknown placeholder, a malformed FAQ entry) fails `npm run build` with a readable message. Revert afterwards.
- [ ] Knowledge plus catalogue is about 10K tokens or less; report the number from `scripts/count-tokens.mjs`.
- [ ] `faq.md` has 30 or more entries, all with an answer.
- [ ] The facts on About, Home, Shop, Checkout and Contact agree with the knowledge (list what you checked).
- [ ] Contact details and the business name come from config everywhere they're shown.
- [ ] `/shipping` and `/privacy` look right at 375, 768, 1024 and 1440 px, with no horizontal scroll and keyboard-reachable links.
- [ ] `npm run lint` and `npm run build` pass.
- [ ] The owner has approved the content (below).

## Owner review

Present:
1. The five knowledge files.
2. The config copy (greetings, welcome, starters, messages).
3. The delivery estimates.
4. The testimonial options.
5. Screenshots of both pages.

Ask the owner directly, since these are their calls:
- **"Is this a real store?"** How honest should Mila be about the demo (the checkout already says test mode)?
- **`WELCOME10`:** may Mila share the test promo code when asked about discounts?
- **Wholesale minimums and the return window:** confirm the drafted values.
