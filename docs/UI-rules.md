# Brew & Bean — UI Rules

> Status: **Part A approved · Part B filled from the Figma homepage (M1, awaiting owner approval) · Part C build plan** · Last updated: 2026-12-01
> Companion docs: [PRD.md](PRD.md), [Tech.md](Tech.md).

The project owner provides a design for the **homepage only** (Figma or screenshots with notes). **Every other surface** (Shop, product modal and page, About, Contact, cart, chat widget, empty and error states) is designed by us, using only the visual language of that homepage. This document is the contract that keeps everything consistent.

- **Part A** holds now, whatever the design turns out to be.
- **Part B** records the exact tokens and patterns pulled from the homepage design. It's filled in during **M1**. Until then, **don't build UI** beyond scaffolding.

---

## Part A — Rules

### A1. Source of truth

1. **The homepage design is the source of truth.** Build the homepage to match it as closely as possible at every breakpoint it shows.
2. **Every other surface is built only from tokens and patterns found on the homepage** (Part B). Before designing a new component, look for the closest existing homepage pattern and reuse its type, spacing, radius, color and motion.
3. **No new colors, fonts, font sizes, radii, shadows or spacing values** unless they're first added to Part B with a short reason (for example "error red, needed for form validation, not present in homepage"). Additions must feel native to the homepage palette.
4. If the design leaves something open (a breakpoint, hover state or dark mode), choose the most restrained option that fits and **note it in Part B → Decisions log**.
5. When in doubt, ask the project owner rather than inventing a new visual direction.

### A2. Tokens and Tailwind usage

- Tokens live in `app/globals.css` under `@theme` (Tailwind v4, CSS-first). Name them by **role**, not by value: `--color-surface`, `--color-ink`, `--color-accent`, `--radius-card`, `--shadow-raised`.
- Components use **token-based utilities only** (`bg-surface`, `text-ink`, `rounded-card`). **No raw hex values, no arbitrary values** (`[#3a2a1f]`, `[13px]`) in components. If you need one, it's a missing token: add it to Part B.
- Spacing follows the scale in Part B (default assumption: a 4/8-pt scale).
- The **chat widget's brand color** comes from `config.json` (`theme.botAccent`) and is exposed as the CSS variable `--color-bot-accent` (it already exists in `globals.css`) so a different business can re-skin the widget without code changes. Its default value equals the site accent from Part B.
- **Dark mode:** not in scope unless the homepage design includes it. Remove the starter `prefers-color-scheme: dark` block from `globals.css` in M3 unless the design calls for it.

### A3. Layout and responsiveness

| Breakpoint | Range | Notes |
|---|---|---|
| Mobile | ≤ 640 px | Single column, 16–20 px side gutters, full-screen chat, bottom-sheet or full-screen product modal |
| Tablet | 641–1024 px | 2-column product grid, chat as a floating window |
| Desktop | > 1024 px | 3–4 column product grid (as the homepage's featured grid suggests), max content width from Part B |

- Use Tailwind's `sm / md / lg / xl` breakpoints mapped to the table above (adjusted in Part B if the design differs).
- One **container** component with the max width and gutters from the design. Every page uses it.
- **Section rhythm:** vertical spacing between page sections copies the homepage (record the value in Part B).
- **No horizontal scrolling** at any width ≥ 320 px.
- Layouts must survive long content: long product names, 3+ flavor notes, 200% browser zoom.

### A4. Typography

- Use the homepage fonts only, loaded through `next/font`. Usually that means one display face and one text face.
- Define **roles**, not ad-hoc sizes: `display`, `h1`, `h2`, `h3`, `body-lg`, `body`, `small`, `label/eyebrow`, `price`. Record the sizes, weights, line heights and letter spacing per breakpoint in Part B.
- Body text line length: **45–75 characters**.
- Prices use tabular numbers if the font supports them.
- Chat messages use `body` (or `small` on mobile if `body` is large). Never smaller than 14 px.

### A5. Color and contrast

- **WCAG 2.1 AA minimum:** 4.5:1 for body text, 3:1 for large text and UI components and focus indicators.
- Check every text-on-surface pairing in Part B and record its contrast ratio.
- Never use color alone to convey state (pair it with an icon or text, for example for errors or the selected frequency).
- Required semantic colors (add them in the homepage's style if they're missing): `success`, `error`, `warning`, `info`. Use them sparingly.

### A6. Imagery

- **Product photos:** one consistent aspect ratio across the site (record it in Part B; a square or 4:5 packshot is typical), the same background treatment, `next/image` with proper `sizes`, and meaningful `alt` text ("Guji Morning, 250 g bag").
- Missing photos are **generated later in the same style** as the owner's existing ones (same lighting, background, angle). Until then, use a neutral placeholder built from tokens, never a broken image.
- **Mila avatar:** to be created. Round, friendly, simple, in the brand palette. An illustrated style that fits the homepage is preferred over a photo, so it doesn't read as a real person. It must stay legible at 32 px.
- Decorative images get `alt=""`.

### A7. Motion

- Subtle and quick: 150–250 ms for UI transitions, ease-out for entering and ease-in for leaving.
- Allowed: fade and slide for the modal, drawer, chat window and greeting bubble; the typing-indicator pulse; a gentle hover lift on cards (only if the homepage uses it); the content **fade-up** on scroll (owner, 2026-11-28; spec in B6), which is longer than 250 ms on purpose.
- **Respect `prefers-reduced-motion`**: disable non-essential motion and keep only opacity changes.
- No motion that blocks interaction or delays content.

### A8. Accessibility (applies to everything)

- Semantic landmarks: `header`, `nav`, `main`, `footer`. One `h1` per page and a logical heading order.
- **Everything works by keyboard**, with a visible focus ring (a token in Part B; never just `outline: none`).
- Touch targets **≥ 44 × 44 px**.
- Dialogs (product modal, cart drawer, chat on mobile): focus trap, Esc to close, return focus to the trigger, background inert.
- Form fields have visible labels (not placeholder-only), errors linked with `aria-describedby`, and an announced error summary.
- Streamed chat replies go into a polite live region (Tech.md section 11).

### A9. Component patterns

Build each pattern from the homepage's look. Record the final specs in Part B.

| Component | Variants / notes |
|---|---|
| **Button** | `primary`, `secondary`, `ghost`, `icon`. States: hover, focus-visible, active, disabled, loading (spinner + label kept). Sizes: `md` (default), `sm` (chat cards), `lg` (hero CTA) |
| **Link** | Inline text link style (underline behavior from the design) |
| **Product card** (Shop) | See B6 2026-11-29. Milk 3:4 photo card; under it the country outline, name, origin · roast, price and size. Hover/focus: espresso 90% panel over the photo (roast · size, summary, flavor chips, brew methods). Green 48 px add circle top right; caramel "New" badge top left. The whole card opens the modal; the add button is a separate target |
| **Roast badge** | One style, with the label text always visible. Optionally a small 1–5 roast scale. Color isn't the only differentiator |
| **Flavor note chips** | Small, quiet chips or a comma list, consistent everywhere |
| **Quantity stepper** | − / value / +, min 1, accessible labels |
| **Product modal** | Large image, details, quantity, Add to cart, close button. Full-screen on mobile. The same content renders as a full page at `/shop/[slug]` |
| **Cart drawer** | Opens from the right on desktop and full-screen on mobile. Lines (image, name, origin · roast · size, unit price, stepper, remove, line total), subtotal, shipping ("Calculated at checkout" or "Free"), **free-shipping progress bar** (with a text label like "$12.00 away from free shipping"), checkout button, empty state |
| **Inputs** | Text, email, textarea, select. Label, hint, error. Same height and radius as the buttons |
| **Toast / inline notice** | For "Added to cart" and similar. Polite live region |
| **Header** | Logo, nav (Home, Shop, About, Contact), cart button with a count badge. Mobile menu pattern taken from the design (or a simple drawer if not shown) |
| **Footer** | From the design. Contact details and links |

### A10. Chat widget spec

The widget is ours to design. It must look like it **belongs to the site**: same fonts, radii, shadows and colors, plus the configurable bot accent. It is built in Chat-roadmap C3 and C4; the owner's decisions of 2026-11-29 are folded in below.

**Visibility** (owner, 2026-11-29)
- On every page **except `/checkout`**.
- The launcher, greeting and window **hide while any other modal dialog is open**: the cart panel, a product modal. The rule is `html:has(dialog:modal:not([data-chat]))`. They come back when that dialog closes.

**Launcher**
- Fixed bottom-right, 24 px from the edges on desktop and 16 px on mobile. A 56 to 64 px circle with Mila's avatar.
- `aria-label="Chat with Mila"` (the name comes from config), plus ", new message" while the unread dot shows.
- While the desktop panel is open, the launcher stays visible and turns into a chevron-down "Minimize chat" button (owner, C3).
- **Unread dot** when a reply finished while the chat was minimized or closed; it clears on open (owner, 2026-11-29).
- On phones, toasts sit above the launcher so the two never overlap.

**Proactive greeting bubble**
- Appears next to or above the launcher about 5 s after load, at most once per chat session, and never after the chat has been opened.
- **Page-aware text** (owner, 2026-11-29): on `/shop/<slug>` it names the coffee ("Questions about Tamale? …"); `/shop` has its own line; everywhere else, the default line. All copy is in config.
- Small card: Mila's avatar (24 to 32 px), one short line, and a dismiss "×" with an accessible label. Clicking the text opens the chat.
- Enters with a gentle fade and slide-up. It isn't announced aggressively (no focus steal).
- Shows on phones too, as a smaller card, and fades out on its own after about 12 s on every screen size. Showing it counts as greeted (owner, C3).

**Chat window**
- A native `<dialog data-chat>`.
- **Desktop or tablet:** opened with `show()`, so it is non-modal and the page stays usable. A floating panel about 380 to 400 px wide × 560 to 640 px tall (capped at the viewport minus margins), anchored bottom-right, with the card radius and raised shadow. The global scroll lock is `html:has(dialog:modal)`, so this panel doesn't lock the page.
- **Mobile: full-screen**, opened with `showModal()` (native focus trap and Esc): 100dvh, safe-area insets respected, composer above the on-screen keyboard. "Mobile" for the chat means under 640 px wide **or a short touch screen** (`(height < 30rem) and (pointer: coarse)`, a phone in landscape; owner, C8). The query lives in `PHONE_QUERY` (`components/chat/hooks.ts`) and the chat utilities in `globals.css`.
- **Persistence:** the conversation survives navigation, reload and closing the tab for **24 hours after the last message** (localStorage; owner, 2026-11-29). Open tabs stay in sync.
- **After a reload** a chat that was open reopens on desktop and comes back minimized on phones. Navigating inside the site never closes it (owner, C3).
- **Links on phones:** a product link opens the product modal, the chat hides, and it comes back open when the modal closes. Links to other pages minimize the chat (owner, C3).
- Anatomy, top to bottom:
  1. **Header:** avatar, "Mila", a status line ("Usually replies instantly", or "Quick answers mode" in quick answers mode), minimize and close buttons. Close asks inline "Start a new chat? This clears the conversation." with **Start over** and **Cancel**. Starting over doesn't reset the server-side message cap.
  2. **Message list:** scrolls, and auto-scrolls to new content unless the visitor has scrolled up (then a "jump to latest" control appears).
  3. **Welcome message + starter chips** (only before the first visitor message): 3 or 4 chips that send the question when clicked.
  4. **Composer:** auto-growing textarea (max about 4 lines), send button, a character counter shown near the limit (500), and a disabled state with a reason. Enter sends; Shift+Enter adds a line.
  5. **Footnote** (tiny, `small`): "Mila is an AI assistant. She can make mistakes." (This is required honesty. Keep it subtle.)

**Messages**
- Mila's messages: left-aligned, avatar on her first message in a group, a neutral surface bubble.
- Visitor messages: right-aligned, accent-colored bubble (contrast checked).
- A Mila message is an **ordered list of parts**: text, product cards, cart chip, lead card, notice. They show in the order they arrived, so "text, cards, more text" reads naturally.
- Basic Markdown rendering (bold, lists, line breaks, links). No headings or images in bubbles. Internal links open the product modal or page without scrolling the page underneath.
- Long words and URLs wrap.

**Typing indicator**
- Three dots in Mila's bubble position, shown from send until the first text arrives. Reduced-motion version: static "Mila is typing…".

**Product card (in chat)**
- Compact horizontal card: thumbnail (about 64 px), name, origin · roast, price.
- An **Add to cart** button (`sm`) and a **View** link that opens the product modal (or the page on a hard load). When the modal closes, focus returns to the card.
- 1 to 3 cards stack vertically under the text they belong to.
- After Add to cart:
  - the button briefly shows "Added ✓";
  - the header cart count updates;
  - **the cart panel doesn't open** and the chat stays open;
  - at the 10-bag line cap, it says so.

**Cart chip (when Mila adds to the cart; owner, 2026-11-29)**
- A small inline confirmation: "Added 2 × Tamale to your cart", using the real quantity added and noting any cap.
- Actions: **Undo** (takes away only the bags Mila added, never below the earlier quantity; bags the visitor added since stay; owner, C4) and **View cart** (opens the cart panel; the chat hides while it's open).
- After Undo, the chip reads "Removed from your cart". When the line was already full, the chip says so with an alert icon and offers only View cart.
- No "Cart limit reached" toast while the chat adds (owner, C4).
- Mila only adds when the visitor clearly asks.

**Lead confirmation card**
- Distinct but on-brand (a subtle border or tinted surface). Title "Ready to send to the team?", rows for Type / Name / Email / Company (if given) / Message / Summary for the team (read-only), then **Send to the team** (primary) and **Edit** (secondary) buttons (owner, C4).
- **Edit makes the fields inline-editable** (decided): Type is a select, visible labels, validation (name required, valid email, message required), errors linked with `aria-describedby`, then Save or Cancel.
- Only the latest lead card can be sent. An older unsent one reads "Replaced by a newer version below" (owner, C4).
- States: idle → sending (button spinner, fields read-only) → sent (card collapses to "Sent ✓ The team will reply within 1 business day.") → failed (inline error + Retry, input kept).
- Leads are in **demo mode** (owner, 2026-11-29): nothing is emailed, but the states run exactly as above.
- **Form mode:** in quick answers mode the same card opens empty and editable, so the visitor can fill it in directly.

**Follow-up chips (owner, 2026-11-29)**
- 2 or 3 suggested next questions under Mila's **latest** reply, once it has finished. Same pill style as the starter chips, 44 px targets.
- Clicking one sends it. They disappear when the next message is sent, and are disabled (like the starter chips) while sending is blocked (owner, C4).

**System states**

| State | Presentation |
|---|---|
| Empty (new session) | Welcome message + starter chips |
| Loading reply | Typing indicator |
| Error | A small error bubble from Mila's side ("Something went wrong, please try again") + **Retry** button. The visitor's message and any partial reply stay |
| Rate limited | Friendly line + when to try again ("in 40 seconds", "in about 3 minutes"). Composer disabled with a live countdown: "You can send again in 0:40" |
| Session cap (20) | Mila's message pointing to the Contact page (a button link). Composer disabled with an explanation. "Start over" clears the view but doesn't lift the cap (the client keeps its count and the server enforces it) |
| Budget | Mila's "short break" line (`bot.messages.budget`) with the Contact page button. Sending pauses for 10 minutes (C3; C6 replaces this with quick answers mode) |
| Quick answers mode | Status line "Quick answers mode" and a one-time intro message. Everything else looks the same (owner, 2026-11-29) |
| Couldn't verify (bot check) | Short notice with **Reload page** and the Contact page link |
| Offline | Inline notice. Sending disabled until the connection is back |

### A11. UI copy voice

- The same voice as Mila: warm, clear, short, plain English (US spelling), with no jargon.
- Buttons are **verbs**: "Add to cart", "Send to the team", "Try again".
- Errors say what happened and what to do next. Never blame the visitor.
- Emojis: rare in UI chrome (Mila's messages can use them in moderation).
- Prices: `$19.00`.

### A12. Page guidance (non-home pages)

- **Shop:** page intro (eyebrow + h1 + one line) with the free-shipping card beside it, then the 12-product grid, then the homepage newsletter band. No filters or sorting.
- **Product modal/page:** see A9. The page version adds a breadcrumb or back link and related products (2–3, optional).
- **About:** built from homepage section patterns (image + text blocks, value or feature rows). Story → sourcing → roasting → closing CTA to the Shop.
- **Contact:** two columns on desktop (contact details + response time + wholesale note pointing to the form or Mila | form; owner swapped the order on 2026-11-29), stacked on mobile with the details first. Form success state replaces the form with a thank-you message.
- **404:** a simple, on-brand message with links to Home and Shop.

---

## Part B — Design tokens and patterns (from the homepage)

> **Source:** the owner's Figma file (file key `E1FWr5lZFrvI2kIHBiE7Hj`, "Page 1"), read on 2026-11-28. It holds **one desktop homepage (1440 px wide)** split into 8 section frames, plus a 5-swatch palette frame. There are **no tablet or mobile frames** and **no Figma variables or styles**: every value below was read from the layers and then named by role here. Section node IDs are listed in C5.
>
> Mirror these tables into `@theme` in `app/globals.css` (Foundation step, C4). Contrast ratios were calculated with the WCAG 2.1 formula, with alpha colors blended onto the background they sit on.

### B1. Color

The design's own palette frame: **espresso `#35281C` · oat `#E9E2DB` · milk `#FDFDFD` · caramel `#FE991D` · leaf `#45643D`**. Three more values appear in the layers: `#507047`, `#3E5737` and `#D9D4D3`.

| Token | Value | Role / usage | Contrast notes |
|---|---|---|---|
| `--color-background` | `#E9E2DB` (oat) | Default page background. Cream bands: coffee range, packaging, testimonials, footer | ink 16.4:1 · ink-muted 7.6:1 · accent as text 5.2:1 |
| `--color-surface` | `#FDFDFD` (milk) | Cards, the white "features" band, the hero product popover, chat window, modal | ink 20.7:1 · ink-muted 8.4:1 |
| `--color-surface-muted` | `#D9D4D3` | Segmented-control track, secondary button ("All coffee") | ink 14.3:1 · ink-muted 7.1:1 · espresso 9.7:1 |
| `--color-inverse` | `#35281C` (espresso) | Dark bands (hero, recipe). Also the testimonial quote text on oat | on-inverse 14.0:1 · espresso on oat 11.1:1 |
| `--color-inverse-raised` | `rgb(253 253 253 / 0.1)` | Pill and circle fills on espresso (header button, recipe "next" arrow) | white text on it 10.3:1 |
| `--color-inverse-raised-hover` | `rgb(253 253 253 / 0.18)` | Hover state of `inverse-raised` (decision) | |
| `--color-globe-ocean` | `#4C3A28` | Hero globe ocean (sampled from the design) | decorative |
| `--color-globe-land` | `#826344` | Hero globe land | decorative |
| `--color-map-land` | `#EDE7E0` | Africa map countries (white borders; origin highlighted in `accent-band` at 20% fill and 80% stroke). From the design | decorative |
| `--color-icon` | `#3C2E1E` | Stat icons and country silhouettes (silhouette fill at 20%). From the design | 12.9:1 on milk |
| `--color-surface-muted-hover` | `#C8C3C2` | Hover of the secondary button (`surface-muted` + 8% ink) | espresso on it 8.2:1 |
| `--color-ink` | `#000000` | Headings and strong text on light surfaces | see above |
| `--color-ink-muted` | `rgb(0 0 0 / 0.7)` | Body and secondary text on light surfaces | 7.6:1 oat · 8.4:1 milk · 7.1:1 muted |
| `--color-ink-warm` | `#35281C` (espresso) | Headings and strong text on light pages (About and later pages) and in the light header (owner) | 11.1:1 oat · 14.0:1 milk |
| `--color-ink-warm-muted` | `rgb(53 40 28 / 0.7)` | Body and secondary text on light pages, nav links in the light header (owner) | 4.8:1 oat |
| `--color-ink-subtle` | `rgb(0 0 0 / 0.3)` | **Decorative only**: the "%" suffix on stats, inactive carousel bars | 2.1:1, never for text that must be read |
| `--color-on-inverse` | `#FDFDFD` | Text on espresso and green | 14.0:1 espresso · 6.6:1 accent · 5.5:1 accent-band |
| `--color-on-inverse-muted` | `rgb(253 253 253 / 0.7)` | Secondary text on espresso | 7.7:1 on espresso. **On accent-band use 0.85** (0.7 gives 3.6:1, which fails; 0.85 gives 4.5:1) |
| `--color-accent` | `#45643D` (leaf) | Primary buttons, active "next" arrow on oat, +/− icons in the accordion | white on it 6.6:1 · as text 5.2:1 oat, 6.6:1 milk |
| `--color-accent-strong` | `#3E5737` | Newsletter input fill. **Also the hover/pressed state of accent** (decision) | white 7.9:1 · 70% white placeholder 4.8:1 |
| `--color-accent-band` | `#507047` | Newsletter band background | white 5.5:1 |
| `--color-highlight` | `#FE991D` (caramel) | Ingredient list on espresso, rating stars, origin dots on the globe | 6.7:1 on espresso. **1.7:1 on oat or milk, so never use it as text on light surfaces.** Stars need a text alternative |
| `--color-border` | `rgb(0 0 0 / 0.3)` | Dividers, outline circles (social buttons, closed accordion rows) | 2.1:1. Fine for dividers; outline buttons rely on their icon for contrast |
| `--color-border-subtle` | `rgb(0 0 0 / 0.1)` | Accordion icon circles (closed state) | decorative |
| `--color-border-strong` | `rgb(0 0 0 / 0.5)` | Outline arrow button on oat | 3.8:1 |
| `--color-border-inverse` | `rgb(253 253 253 / 0.7)` | Outline circles on espresso (recipe steps, "prev" arrow) | 7.7:1 |
| `--color-divider-inverse` | `rgb(253 253 253 / 0.3)` | Divider line on espresso | decorative |
| `--color-focus` | `#35281C` | Focus ring on light surfaces (decision) | 11.1:1 oat · 14.0:1 milk · 9.7:1 muted |
| `--color-focus-inverse` | `#FDFDFD` | Focus ring on espresso and green (decision) | 14.0:1 · 5.5:1 |
| `--color-success` | = accent `#45643D` | Success states (decision) | 5.2:1 oat |
| `--color-error` | `#9E3B26` (brick, **new**) | Form and chat errors. Not in the design: a warm red that fits the palette (decision) | 5.3:1 oat · 6.6:1 milk · white on it 6.6:1 |
| `--color-warning` | caramel `#FE991D` as a **fill** with espresso text | Warnings (decision) | espresso on caramel 6.7:1 |
| `--color-info` | = espresso `#35281C` | Neutral notices (decision) | |
| `--color-bot-accent` | = accent `#45643D` (overridable from config) | Chat widget accent | |
| `--color-shadow` | `#2E2318` | Shadow tint (from the hero popover's blurred shadow) | n/a |

### B2. Typography

**One typeface: Poppins** (Google Fonts, loaded through `next/font/google`), weights **400, 500, 600 and 700**. Figma's "normal" line height for Poppins comes out at about 1.5.

| Role | Used for (homepage) | Desktop size / line height (design) | Mobile (decision) | Weight | Notes |
|---|---|---|---|---|---|
| display | Hero h1, testimonial quote | 56 / 72 | 36 / 44 | 600 | |
| h1 | Page titles on non-home pages | = h2 | = h2 | 600 | The homepage h1 is the hero's display text |
| h2 | Section titles, recipe step text | 44 / 64 | 32 / 40 | 600 | The design mixes 56 and 64 line height; standardized on 64 (decision) |
| h3 | Product names under cards, stat values, recipe heading, ingredient list | 32 / 48 | 24 / 32 | 600 | |
| h4 | Hero product popover title | 24 / 32 | 20 / 28 | 600 | |
| body | Paragraphs, nav links, inputs | 16 / 24 | 16 / 24 | 400 | Hero and coffee-range paragraphs use **500** in the design; keep 500 there |
| body-strong | Buttons, open accordion title, footer headings, names | 16 / 24 | 16 / 24 | 700 | |
| small | Feature text, accordion body | 14 / 22 | 14 / 22 | 400 or 500 | |
| small-tight | Globe popup text | 14 / 20 | 14 / 20 | 500 or 600 | |
| eyebrow | Section labels | 12 / 18 | 12 / 18 | 500 | Uppercase, no extra tracking. The design shows placeholder "OVERLINE" text; we write real labels |
| price | Not in the design | 16 / 24 (cards) · 24 / 32 (modal) | same | 600 | `tabular-nums` (decision) |

### B3. Spacing, layout, grid

| Token | Value |
|---|---|
| Grid | **12 columns × 72 px with 24 px gutters = 1128 px** content width. The 72 px column is also the size of every icon circle |
| Spacing scale | Tailwind's default 4 px scale. Key values seen: 4 (control inset), 8–16 (eyebrow → title → text), 24 (grid gap, card → caption), 48–80 (intro → content), 106 (section padding) |
| Container max width | `1128px` |
| Wide photo band | `--aspect-wide` = 11 / 5 (2.2:1), the About photo from 640 px up; 4:3 below (owner screenshot) |
| Side gutters | Design: 156 px at 1440. Ours: **20 px mobile · 32 px tablet · min 48 px desktop**, centered above that (decision) |
| Section vertical padding | **106 px** top and bottom on desktop (design). **64 px mobile · 80 px tablet** (decision) |
| Control heights | 44 (header pill button) · 56 (buttons, segmented thumb, input button) · 64 (segmented track, email field, secondary button) · 72 (icon and arrow circles) |
| Product grid | Desktop **3 × 360 px, 24 px gap** (homepage cards). Tablet 2 columns, mobile 1 column (A3). Shop uses the same 3-column grid (decision) |
| Breakpoints | Same as A3: base = mobile, `xs` 375 (small-phone tweaks only, B6), `sm` 640, `lg` 1024. The design frame is 1440 |

### B4. Shape and elevation

| Token | Value | Usage |
|---|---|---|
| `--radius-full` | `9999px` (design uses 100 px) | **All buttons, inputs, segmented controls, icon circles**, launcher, avatars, chips |
| `--radius-card` | `12px` | Product cards, modal, chat window, cart drawer panel corners, textareas (decision) |
| `--radius-sm` | `8px` | Small floating cards (hero product popover), chat bubbles, toasts |
| (none) | `0` | Image panels (packaging photo panel has square corners) |
| `--shadow-raised` | `0 24px 48px -12px rgb(46 35 24 / 0.35)` | Hero popover, chat window, greeting bubble. Derived from the design's blurred `#2E2318` rectangle (decision) |
| `--shadow-overlay` | `0 32px 64px -16px rgb(46 35 24 / 0.45)` + backdrop `rgb(53 40 28 / 0.6)` | Modal, drawer (decision) |
| Border width | `1px` (dividers, outline circles). `2px` for the active carousel bar | |

The design uses **no shadows on light surfaces**: cards are flat white on oat.

### B5. Component specs observed on the homepage

| Pattern | Observed spec |
|---|---|
| Primary button | Leaf fill, white 16/700 text, pill, 56 h (16 px vertical padding), hero width 264 |
| Secondary button | `surface-muted` fill, espresso 16/700 text, pill, 64 h, 360 w ("All coffee") |
| Inverse button | `inverse-raised` (white 10%) on espresso, white 16/700, pill, 44 h × 168 w (header) |
| Icon button | 72 px circle with a 24 px chevron. Variants: outline (`border-strong` on light, `border-inverse` on dark), filled (accent with white icon on light, `inverse-raised` on dark) |
| Segmented control | `surface-muted` track 64 h pill, 4 px inset; active thumb milk 56 h, label 16/700 ink; inactive label 16/500 ink-muted |
| Email field + button | 64 h pill in `accent-strong`, placeholder 16/400 at 70% white, milk pill button inset 4 px (164 × 56) with 16/700 ink-muted text |
| Product card (home) | Milk card 360 × 480, radius 12, bag photo about 201 × 384 centered. Below the card (24 px gap): country silhouette (~48 px) + name h3 + origin 16/500 ink-muted. **No price or button in the design** (see C5) |
| Hero product popover | Milk card 408 × 238, radius 8, raised shadow. Bag 97 × 190 on the left; title h4, text small ink-muted; country silhouette + "Country of origin" 14/600 + value 14/500 |
| Stat row | 56 milk circle with a 32 px line icon · label 16/500 ink-muted · value h3 + "%" 16/600 ink-subtle |
| Feature column | 72 oat circle with a 32 px icon · title 16/700 · text small/22 ink-muted, centered, 360 wide |
| Accordion | 456 wide; 1 px `border` dividers (the open item's dividers are solid ink); 72 circle icon (closed: `border-subtle` outline, open: milk fill); title 16/400 ink-muted closed, 16/700 ink open; body small/22 ink; 12 px +/− in accent on the right |
| Step indicator | 72 circles: active = milk fill with 16/700 text in espresso at 70%; inactive = `border-inverse` outline with 16/400 at 70% white |
| Carousel progress | 72 × 2 ink (active) and 72 × 1 `ink-subtle` (inactive) bars, 24 gap |
| Testimonial | 128 × 24 caramel stars · eyebrow · display quote in espresso, centered, 744 max width · 72 round avatar photo · name 16/700 |
| Header | 93 tall on espresso. Logo 73 × 45 SVG on the left · 4 nav links 16/400 white, centered · inverse pill button on the right. No mobile menu in the design |
| Footer | Oat. Logo + copyright 16/400 ink-muted · three 72 outline social circles (20 px filled icons, 16 gap) · two link columns (heading 16/700, links 16/400 ink-muted, 38 px row step) |
| Section patterns | Centered intro (eyebrow + h2 + body, 552–792 wide) · left intro · dark band · image + accordion split · 3-column features · 3-card grid · step carousel with illustration · quote carousel · full-width CTA band (newsletter) |
| Icons | Custom thin-line icons (~1.5 px stroke), 32 px inside circles; chevrons 24 px; social icons 20 px filled. Exported from Figma, not from a library. **Chevrons and +/− exist only as PNGs** in the file |
| Image treatment | Packshots: kraft and paper bags on a milk background, centered in a 3:4 card. Packaging photo on a square-cornered milk panel. Illustrations: brown-toned globe (hero), white-line Africa map with one country tinted green (coffee range), white-line moka pot sketch (recipe). Country silhouettes in light grey with a dark outline |
| Motion seen in the design | None (static frames). Interactive patterns are implied: tabs, accordion, two carousels, globe origin dots with a cursor (hover → popover) |

### B6. Decisions log

Record every choice made where the design was silent (newest first).

| Date | Decision | Reason |
|---|---|---|
| 2026-12-01 | **Chat accessibility audit (C8, WCAG 2.1 AA), measured in the browser with the WCAG formula:**<br>• Text: header name `ink-warm` on milk 14.0:1; status line, field labels and the composer placeholder `ink-warm-muted` on milk 5.4:1; Mila's bubble `ink-warm` on oat 11.1:1; visitor bubble milk on `bot-accent` 6.6:1; Add to cart, Send and Retry milk on `bot-accent` 6.6:1; chips and View `bot-accent` / `ink-warm` on milk 6.6:1 / 14.0:1; lead card Edit `ink-warm` on `surface-muted` 9.7:1; error icon `error` on milk 6.6:1.<br>• Non-text: composer border 14.0:1; the visitor bubble against the oat page 5.2:1. Notice and lead card container borders (2.1:1) are decorative: the icon and text identify them.<br>• Changes: the "Jump to latest" pill grows from 36 to **44 px** (`h-11`, A8 targets); each chat card's Add to cart is described by the coffee's name; the live region reads plain text, not Markdown.<br>• Checked: keyboard path launcher → composer → chips → cards → product modal (focus returns to View) → Esc minimizes (focus returns to the launcher); reduced motion (1 ms animations, static "Mila is typing…"); 200% zoom (panel 384 × 326 px, composer visible); no horizontal scroll at 320, 375, 768, 1024 and 1440 on Home, Shop, a product page, About and Contact.<br>• **Phone landscape (owner approved, C8):** on an 844 × 390 phone the 640 px switch showed the floating panel, leaving about 72 px for messages. The chat is now full screen also when `(height < 30rem) and (pointer: coarse)`; desktop at 200% zoom (a mouse) keeps the panel. The panel's radius and shadow moved from `sm:` classes into the `chat-dialog` utility, so both follow the same query. | WCAG 2.1 AA, Chat-roadmap C8 |
| 2026-11-29 | **Owner:** the homepage "Our selection" button reads "All coffee" (was "All coffees"). | Owner request |
| 2026-11-29 | **Owner (floating cart button, quiet add on Shop):**<br>• The shop card's add button no longer opens the cart: it shows its check and the count pops. Screen readers hear "… added to your cart."; at 10 bags a "Cart limit reached" toast shows instead (the toast gains a warning tone: caramel circle, espresso alert icon). The product modal and product page still open the cart.<br>• **Floating button:** 56 px `inverse` (espresso) circle, 24 px milk bag icon, 1 px `divider-inverse` ring, `shadow-raised`, the header's caramel count badge. Fixed top right: 16 px from the edges on phones, 24 px from 640 px. Hover: `inverse-raised` overlay. Focus ring milk, inside the circle.<br>• Shown on every page with the site header, only while the cart has items **and** the header is fully out of view. Fades, scales from 75% and drops 8 px over 200 ms (ease-out in, ease-in out). Hidden, it can't be focused.<br>• Shop card details panel: shows on hover, **keyboard** focus or a first tap. Mouse and touch clicks drop focus, so no card stays highlighted. | Owner answers |
| 2026-11-29 | **Owner (chat widget, C3 sign-off):**<br>• Avatar: option A, a smiling espresso bean with milk eyes and caramel cheeks on a leaf-green circle (`public/brand/mila.svg`).<br>• Widget copy lives in config under `bot.ui`; new lines "Chat with Mila, new message", "Message Mila" and the budget message.<br>• Launcher: 60 px; while the desktop panel is open it becomes "Minimize chat" with a chevron.<br>• Bubbles: Mila on oat (`background`) with a small top-left corner, the visitor on `bot-accent` with milk text; notices are milk cards with a border and a red alert icon.<br>• Desktop panel 384 × 600 px (capped), 100 px above the bottom edge; phones full screen, sized to the visual viewport.<br>• Composer: counter from 400 characters, red at 500; the reason line under the field always says why Send is off.<br>• Toasts sit 96 px from the bottom on phones, above the launcher.<br>Details in A10. | Owner, C3 review |
| 2026-11-29 | **Owner (chat widget, Chat-roadmap):**<br>• Hidden on `/checkout` and while the cart panel or a product modal is open.<br>• Page-aware greeting, unread dot on the launcher, follow-up chips under the latest reply.<br>• Cart chip with Undo when Mila adds to the cart; the cart panel never pops open from the chat.<br>• Inline editing on the lead card, plus an empty form mode for quick answers mode.<br>• Chat kept in localStorage for 24 h.<br>• The desktop chat is a non-modal `<dialog>`, so the global scroll lock becomes `html:has(dialog:modal)`.<br>• Mila’s avatar is a hand-drawn SVG (`public/brand/mila.svg`, C3).<br>Details in A10. | Owner answers |
| 2026-11-29 | **Owner (checkout):**<br>• **Shell:** no site header, footer or cart button. An oat header with the logo (home) and "Back to cart" (shop + cart panel open); on the confirmation page it reads "Back to shop". Pages are `noindex`.<br>• **`/checkout`:** 960 px column: eyebrow "Checkout", h2-role h1 "Almost yours", one line ("Secure payment by Stripe. Your coffee is roasted to order and ships within 48 hours."), then the **test-mode notice**: `warning` (caramel) card, espresso text (6.7:1), alert icon, "Test mode: no real payment is taken. Use card 4242 4242 4242 4242, any future date and any CVC." and a "Copy card number" pill (`inverse` at 10%, shows a check and "Copied" for 2 s). Below it Stripe's form sits on a milk `radius-card` panel. Loading, empty, error and not-set-up states use the same milk panel with a 72 px oat icon circle.<br>• **Stripe's form** is styled by `branding_settings`: milk background, `accent` pill buttons, Montserrat (Stripe offers no Poppins; Montserrat is the closest geometric face).<br>• **Confirmation:** 720 px milk card: 56 px `accent` check circle, h1 "Thanks, {first name}! Your order is confirmed.", order number, item rows, subtotal / discount / shipping / total paid (h4-compact), "Shipping to" and "Contact" columns, primary "Continue shopping". | Owner answers |
| 2026-11-29 | **Owner (product modal fits the screen):** the modal shows only **three facts** under the divider: Flavor notes, Best brewed with and Who it's for (Story, Not for and With milk are no longer shown; Mila still knows them). From 1024 px the oat photo panel has no minimum height and takes the height of the details column, so the whole modal fits the viewport with the same 32 px gap above and below. Spacing under the description tightened (24 px before the cart panel and around the divider, 20 px between facts). The full page `/shop/[slug]` shows the same content. | Owner request |
| 2026-11-29 | **Owner (Shop, product modal, cart):**<br>• **Shop page:** light header; intro in columns 1 to 6 (eyebrow "Shop", h1 "All our coffees" in the display role, "Twelve single origins, roasted to order and shipped within 48 hours."), a milk card in columns 8 to 12 with a 56 px oat truck circle and "Free shipping on orders over $45". Grid 3 / 2 / 1 columns, 24 px gap, cards fade up in rows. The homepage newsletter band closes the page.<br>• **Card:** milk, `radius-card`, 3:4, bag inset 48 px top and bottom. Under it: 56 px country outline, name in h4 (24/32), "Origin · Roast" 16/500 muted, price 16/600 tabular and "250 g" small on the right. On hover or focus an `inverse` 90% panel fades in over the photo (250 ms) with eyebrow roast · size, summary 16/500, "Flavor notes" chips in `inverse-raised`, "Best brewed with". No price or link in it; the bag stays still. Touch: first tap shows it, second opens the product; tapping elsewhere hides it. "New" badge: caramel pill, espresso eyebrow text (6.7:1). Add button: 48 px `accent` circle, white bag-plus icon, top right; after adding it shows a check for 1.5 s.<br>• **Header badge:** caramel with an espresso number, 20 px, pops (300 ms scale) when the count changes. The owner asked for white on caramel; it measures 2.1:1, so the owner chose espresso.<br>• **Cart panel:** native modal `<dialog>`, 448 px from 640 px (full screen below), milk, `shadow-overlay`, espresso 60% backdrop, slides in from the right over 250 ms. Header "Your cart (n items)" + 44 px close; a notice strip on oat ("Tamale added to your cart.") in a live region; free-shipping text + 8 px bar (`accent` on oat); lines with a 72 × 96 oat thumbnail, a 44 px oat stepper (max 10, ends use `aria-disabled`) and a "Remove" text button with a trash icon; footer with Subtotal (h4-compact), Shipping, the primary "Checkout" button and a "Continue shopping" text button. Removing a line moves focus to the panel heading.<br>• **Product modal:** max 960 px milk panel, `radius-card`, pops in; full screen on phones. Photo on an oat panel on the left; eyebrow, h2 name, outline + region, price 24/32, description, a 56 px stepper + "Add to cart · $total", free-shipping line, then flavor notes, brew methods and the product file's Story / Who it's for / Not for / With milk. A skeleton of oat blocks shows while it streams in. The full page `/shop/[slug]` shows the same content in a milk card with an "All coffees" back link. | Owner answers |
| 2026-11-29 | **Owner (nav):** the design's "Our Coffee" link (header, mobile menu, footer "Explore") is now **"Home"** → `/`, behaving like the logo. It's marked current (`aria-current`) on the homepage. The header and footer logos now use `HashLink` too, and `HashLink` scrolls back to the top when the link points to the page you're on (Next's `Link` would refresh and not scroll). The `#our-coffee` anchor stays on the homepage section.<br>• **Page changes land at the very top** (owner): Next's own scroll stops at the top of the page content, under the 93 px header, so a footer link hid the header. A `HashLink` to another page with no hash now asks `components/layout/PageTopScroll.tsx` (mounted in the root layout) to scroll to 0 before paint. Back/forward keep their restored position, links to `/#section` still land on the section, and plain `Link`s (product links, the future modal) keep Next's default. | Owner request |
| 2026-11-29 | **Owner (About photos and Company history):**<br>• Intro photo is now `public/about/barista-steaming-milk.jpg` (Pexels, resized to 2400 px), same 2.2:1 crop.<br>• Company history is cut to **four milestones**, newest first: Today · Mar 2024 compostable bags · Jun 2019 first direct-trade farm · May 2016 where it started. Apr 2018 (roastery) and Sep 2021 (subscriptions) are removed, and so are "View more" and its client component.<br>• A photo (`public/about/baristas-at-the-grinder.jpg`, cropped to cut the ceiling, 1400 px) sits under the title in columns 1 to 5, `radius-card`. From 1024 px the section is one 4-row grid with the list as a **subgrid**: the title shares row 1 with "Today", and the photo spans rows 2 to 4, from the first divider to the end of the last text (the last item has no bottom padding). Below 1024 px: title, photo (1:1 on phones, 4:3 from 640 px), list. The photo fades up with the title. | Owner answers |
| 2026-11-29 | **Owner (Contact page, from two owner screenshots):**<br>• **Intro:** like the About intro (columns 1 to 6, fades up on load): eyebrow "Contact", h1 "Get in touch" in the display role, two paragraphs 16/500 `ink-warm-muted` capped at 552 px. The right half stays empty.<br>• **Card:** one milk card, `radius-card`, on the oat page (64 px side padding on desktop, 48 px tablet, 20 px phone), fading up 120 ms after the intro. Details in columns 1 to 5, form in columns 7 to 12. Below 1024 px: details first, then a 1 px `border` line, then the form.<br>• **Details:** h2s in the h4 role ("Email us", "Chat with us", "Wholesale", "Follow us"), text 16/400 `ink-warm-muted`, links underlined in `ink-warm` (hover `ink-warm-muted`). Email + "We reply within 1 business day." (14/22). "Chat with Mila" fires the `bb:open-chat` window event (`lib/chat-events.ts`); it does nothing until the widget listens for it (M7). Social links are text links (owner), sharing `SOCIAL_LINKS` in `nav.ts` with the footer.<br>• **Inputs:** 14/22 500 label above each field ("(optional)" in muted 400). Text fields and the select are 64 px pills (`radius-full`, like the newsletter field), the textarea is `radius-card` (160 px min, resizable). Fill `background` (oat) with a 1 px `border-strong` outline (3.9:1 on milk, WCAG 1.4.11), hover `ink-warm`, error `error`. Native select with our 16 px chevron. `autofill-oat` keeps the fill when the browser autofills.<br>• **Validation:** checked on submit; each error clears as its field changes. Inline error 14/22 in `error` with the alert icon under the field (24 px in, like the newsletter), `aria-invalid` + `aria-describedby`, and an error summary box (1 px `error` border, `radius-sm`) above the fields that takes focus and links to each field.<br>• **Sending:** primary button "Send message" (264 px from 640 px, full width on phones) with the newsletter's spinner, fields read-only. Failure: inline error with the email address above the button, input kept, button becomes "Try again". Success replaces the form: 56 px `accent` circle with a check, h2 "Thanks, {first name}! Your message is on its way." (takes focus), reply line, secondary "Send another message". Privacy line 14/22 under the button links to `/privacy` (404 until built). | Owner answers |
| 2026-11-28 | **Owner (About, sections 3 to 5):**<br>• **Company history:** eyebrow "Our story" + h2 "Company history" in columns 1 to 5, at the top of its section (not sticky: the owner removed it); timeline in columns 7 to 12. Each milestone: 56 px milk circle with a 32 px line icon (new `components/ui/history-icons.tsx`, 1.25 px stroke like the feature icons), date 16/700, title 16/500 `ink-warm-muted` (both inside the h3), text 14/22 `ink-warm`, 1 px `border` between items. 4 shown, 2 older ones behind a grey secondary pill "View more" with the accordion's +/− (now shared as `components/ui/PlusMinus.tsx`) that opens them in place (200 ms, 0fr to 1fr) and becomes "Show less".<br>• **Stats:** 4 cards, 2 × 2 from 640 px, 24 px gap, `radius-card`, colors milk · espresso · `surface-muted` · `accent`. Uppercase label at the top, number at the bottom in the display role (no new size), suffix inline ("500k+", "48 h"). Numbers count up over 0.8 s when in view (`CountUp`, like the stat meters); screen readers get the full value. No visible heading (hidden h2 "Brew & Bean in numbers").<br>• **Contact band:** espresso band, centered eyebrow "Contact", h2 "Questions, wholesale or gift orders? Let's talk.", one line of text, primary "Contact us" button to `/contact` (404 until the Contact page exists). No contact details here.<br>• Order (owner): story → stats → history → contact. Story, stats and history sit on oat with 106 px between them (bottom padding only), so the page reads as one flow. | Owner answers |
| 2026-11-28 | **Owner (About, section 1):**<br>• Built from an owner screenshot. Oat page background with **espresso text** (`ink-warm`, muted `ink-warm-muted`) instead of black.<br>• Intro in the left half (columns 1 to 6; the owner moved it from the right): eyebrow "About us", h1 "Obsessed with great coffee." in the display role, intro 16/500 capped at 456 px.<br>• Photo `public/about/barista-tamping.jpg` across the content width, `radius-card`, cropped to 2.2:1 (4:3 on phones), loaded eagerly as the likely LCP image.<br>• Story block: h2 in columns 1 to 5, three paragraphs in columns 7 to 12, 24 px apart.<br>• Motion: intro and photo fade up on load (like the hero, photo 120 ms later); the story block fades up on scroll, heading then text.<br>• Copy states store facts recorded in PRD 2 (founded 2016 in a Portland garage, roasted to order, ships within 48 hours of roasting). | Owner answers |
| 2026-11-28 | **Owner (light header):** every page except Home gets an oat header with espresso logo and links (`ink-warm-muted`, `ink-warm` on hover) and a 1 px `border` line under it, full viewport width. Cart button in `surface-muted`; "Subscribe" becomes the green primary pill. The mobile menu panel follows the header. Home keeps the espresso header because its hero is espresso. The current page's nav link is full color and underlined on both versions (`aria-current="page"`; `/shop/...` marks Shop) | Owner answers |
| 2026-11-28 | **Links to homepage sections** (`/#our-coffee`, `/#newsletter`) go through `components/ui/HashLink.tsx` (header, mobile menu, footer and every `ButtonLink`). On the page that holds the section it scrolls there itself (smooth, or instant with reduced motion) and only updates the hash; from other pages it navigates normally. Next's `Link` treats a click on the current URL as a refresh: it refetched and re-rendered the page and didn't scroll | Owner bug report |
| 2026-11-28 | **Our own 404** (`app/not-found.tsx`, A12): eyebrow "Error 404", h1 "We couldn't find that page", a short line, "Back to home" (primary) and "Browse all coffee" (secondary). Next's default 404 injected unlayered `body` styles (white text on black in dark mode) that stayed on the page after navigating away and turned our text white | Owner bug report; A12 |
| 2026-11-28 | **Owner (section 7, newsletter):**<br>• **UI demo only: nothing is sent.** A valid email shows a 600 ms sending state (spinner in the button, label kept, field read-only), then a toast, and the field clears.<br>• Copy: eyebrow "Newsletter", h2 "Be first in line for the freshest news. Only for true coffee lovers.", close translation of the paragraph (85% milk, see B1). Button "Subscribe", matching the header pill.<br>• Field label is visually hidden ("Email address"), placeholder "Email" as in the design (resolves the C6 question).<br>• Invalid or empty email: inline message in milk with an alert icon under the field ("Please enter a valid email address."), a milk border on the field, focus back in the field; no toast. Typing clears it.<br>• **Toast** (`components/ui/Toast.tsx`, reusable for "Added to cart"): bottom center, 24 px from the bottom, max 400 px, milk card, `radius-sm`, `shadow-raised`, green check circle, title 16/700 + text 14/22 muted, 44 px close button, pop-in entrance, auto-hides after 5 s, polite live region.<br>• Phones: the button narrows to 128 px. | Owner answers |
| 2026-11-28 | **Owner (section 8, footer):**<br>• The header logo (`Logo`) in ink, same size as the header. "© 2026 Brew & Bean. All rights reserved." (fixed year).<br>• Columns "Explore" (Our Coffee, About, Shop) and "Help" (Shipping & returns → `/shipping`, Privacy policy → `/privacy`, Contact). The policy pages don't exist yet and show the 404 (PRD 12).<br>• Social icons exported from the Figma by the owner (`components/ui/social-icons.tsx`, `currentColor`) in 72 px outline circles; they open each platform's homepage in a new tab, since the brand is fictional. Hover: 10% ink fill.<br>• Desktop: brand block in columns 1–6, link columns at 7 and 10 (as the design). Below 1024 px the brand block sits on top and the two link columns sit side by side. | Owner answers |
| 2026-11-28 | **`xs` breakpoint (375 px)** added. Below it, the recipe circles shrink to 44 px (8 px gaps) and the testimonial progress lines to 32 px (8 px gaps), so nothing scrolls sideways at 320 px | A3: no horizontal scroll ≥ 320 px |
| 2026-11-28 | **Owner (section 6, testimonials):**<br>• Read from an owner screenshot. Photos in `public/testimonials/` (the design's avatar at 144 px; the two new ones are 72 px, so slightly soft on retina; owner OK for now).<br>• Copy: eyebrow "What our customers say" (the section's h2). Reviews: Emma Lawson "Every sip is a journey through a little piece of the planet." · Olivia Bennett "Freshly roasted, beautifully packed and gone far too fast." · Daniel Hayes "The only subscription I've never thought of canceling." International names, no city.<br>• Always 5 stars in `highlight` (the globe-dot orange), 24 px each with 2 px gaps (128 × 24), labeled "Rated 5 out of 5".<br>• The quote box is **888 px** instead of the design's 744: the English quotes need ~865 px to stay on 2 lines at 1440.<br>• Quote, photo and name slide exactly like the recipe steps (shared `useSlider`, 500 ms, clipped to the center column). The dark progress line **glides** to the current review; the lines are not clickable. Stops at both ends; the usable arrow is filled `accent`, the other is the design's `border-strong` outline (shared `ArrowButton`). Touch swipe: right = next.<br>• Below 1024 px the 56 px arrows flank the progress lines under the quote, and the lines shrink to 48 px with 12 px gaps on phones. | Owner answers |
| 2026-11-28 | **Owner (section 5, recipe):**<br>• Read from an owner screenshot (Figma quota ran out). Illustration: the owner's moka pot SVG, coordinates rounded to 0.1 px (326 → 234 KB, 78 KB gzipped) in `public/illustrations/moka-pot.svg`, lazy-loaded, `alt=""`.<br>• Copy: eyebrow "Recipe", heading "Make a caramel macchiato in just a few minutes", close translation of the intro. Ingredients: **Ipanema** coffee (milk-friendly; the design said Tamale), Fresh milk (owner: closer in length to the others), Brown sugar, Caramel sauce (the design's 4th was a placeholder). The coffee name comes from the catalogue and links to `/shop/ipanema`. 5 layered steps (cup and sugar, moka pot, froth milk, pour, caramel drizzle).<br>• All blocks align to the container (the design's top block sits ~20 px further in than the steps).<br>• Step circles are tabs (Left/Right/Home/End). Active: a milk circle **glides** to the chosen number (500 ms); number 16/700 espresso at 70%. Inactive: `border-inverse` outline, 16/400 milk at 70%, hover `inverse-raised`.<br>• Step text **slides across its own column, clipped** (500 ms, `--ease-slide`): forward enters from the left and leaves to the right, backward the reverse. All steps share one grid cell, so the block never changes height.<br>• Stops at 01 and 05: the usable arrow is filled `inverse-raised`; the arrow that can't go further is the design's outline with a 70% chevron (`aria-disabled`, keeps focus). Chevrons drawn by us (24 px, 1.5 stroke).<br>• Touch swipe follows the motion: dragging **right** goes to the next step.<br>• Mobile: circles and arrows shrink to 56 px (12 px gap), moka pot centered under the arrows (200 px mobile, 240 px tablet). | Owner answers |
| 2026-11-28 | **Owner (section 4, packaging):**<br>• Read from an owner screenshot plus exported assets (the Figma API quota ran out). The owner recolored the open item's circle to `accent`, the hero CTA green.<br>• Copy: eyebrow "Our packaging", h2 "Kept fresh in 100% compostable packaging" (the design says "biodegradable"; changed to match the store fact). The intro is a close translation. Item titles are polished; the 4 item texts are ours and all about packaging (the design's only text was a coffee-quality placeholder).<br>• The first item is open on load and one item is always open: clicking the open item does nothing, and its button gets `aria-disabled`. Up/Down/Home/End move between headers.<br>• Open item: circle filled `accent` with a milk icon, title bold in ink, text 14/22 in ink, row padding 44 px (32 px below 1024 px). Closed: 10% ink ring, 30% ink icon, title in `ink-muted`, 24 px padding; on hover the ring goes to 30%, the icon to 70% and the title to ink.<br>• **The lines above and below the open item are full black**; the others stay at 30% ink.<br>• The 12 px "+" (1.5 px stroke, `accent`) rotates its vertical bar flat into "−". Height (0fr → 1fr grid rows), padding, colors and the symbol all animate over 200 ms.<br>• Photo: one bag cutout (`public/brand/packaging.png`) on a square, square-cornered milk panel, running off the bottom edge as in the design. Below 1024 px it sits under the accordion, full width, capped at 552 px.<br>• Icons are inline `currentColor` SVGs (`components/ui/packaging-icons.tsx`). The design's +/− PNGs weren't exported; the owner asked us to draw them. | Owner answers |
| 2026-11-28 | **Owner (fade-up on scroll, all homepage sections):**<br>• Content blocks rise 24 px and fade in over 700 ms (`--ease-reveal`, an ease-out curve), once, when about 20% of the block is on screen (`components/ui/Reveal.tsx`).<br>• The intro goes first; items in a row follow 120 ms apart, left to right. Below 640 px nothing is staggered, because stacked blocks enter one at a time.<br>• The hero is already on screen, so it plays the same fade-up on load in CSS (`animate-fade-up`), with the globe 120 ms after the text. This way it doesn't wait for hydration.<br>• Reduced motion: opacity fade only. Without JavaScript the content shows normally (`@media (scripting: enabled)`).<br>• After the fade, no transform is left, so no stacking context is added. | Owner answers |
| 2026-11-28 | **Owner (section 3, Why Brew & Bean):**<br>• Copy: eyebrow "Why Brew & Bean", h2 "Experience what makes our coffee unique". Intro: "From sourcing, roasting and storage to packaging and sorting, every detail gets real care and attention." (No em dashes.)<br>• Features: Quality bean selection · **Compostable packaging** (a store fact, so the M2 knowledge content must agree) · Rare single origins, each with its own text.<br>• 3 columns from 640 px, stacked below with 40 px between.<br>• The English title needs ~870 px, so its box is the full content width instead of the design's 792 px, which keeps it on one line at 1440.<br>• The Figma icons are inline SVG components (`components/ui/feature-icons.tsx`). The design's five loose packaging vectors are combined into one 32 px icon at their exact Figma offsets. | Owner answers / design gap |
| 2026-11-28 | **Owner (section 2, new flavors):**<br>• Presents Tamale and Oruro as our two "new flavors". Oruro moved to Rwanda so the design's Africa map fits both.<br>• Copy: eyebrow "New flavors", title "Two new flavors worth waking up for".<br>• Switching tabs slides the whole panel (bag, map, text, stats) out to the right and the next one in from the left, across the full viewport width in 600 ms. Arrow, Home and End keys switch tabs.<br>• Each stat icon circle gets a ring in 50% ink (`border-strong`; the owner raised it from 30%) covering its percentage, starting at 12 o'clock and going clockwise. When the panel comes into view or slides in, the ring draws and the number counts up over 0.8 s. | Owner answers |
| 2026-11-28 | **Owner (section 2, our selection):**<br>• Cards show 1906, Ipanema and Varadero (featured and not new), each with its real country outline.<br>• On hover, keyboard focus or a first tap, the bag scales 1.6× from the top and moves down 120 px, so about half of it shows (500 ms).<br>• The card then scrolls (thin scrollbar and a "Scroll for details" pill) to reveal roast and size, the summary, flavor-note chips, brew methods, the price per 250 g and a "View coffee" link.<br>• Leaving the card scrolls it back to the top; on touch, tapping outside resets it.<br>• Opening "View coffee" by mouse or touch also resets the card, so it's zoomed out when the modal closes (owner, 2026-11-29). By keyboard, focus returns to the link and the card stays open. | Owner answers |
| 2026-11-28 | The Africa map is drawn in code (world-atlas 110m), once per page as an SVG symbol, so any African origin can be highlighted. The section intro uses the h2 token's 64 px line height, where the design shows 56 | Not in the design |
| 2026-11-28 | **Owner:** the hero paragraph and the header nav links (desktop and mobile menu) use `on-inverse-muted` (70% milk, 7.7:1 on espresso) instead of the design's full milk. Nav links go to full milk on hover | Owner request; deviates from the Figma |
| 2026-11-28 | **Owner (hero):**<br>• Logo is "brew & bean®" in the "kafa®" logo's exact font (Poppins SemiBold 27.75 px), letter spacing (−0.03 em), baseline, ® placement and color, generated as SVG outlines (`components/brand/Logo.tsx`). It is 182 × 45 instead of 73 × 45.<br>• Nav is Our Coffee (`/#our-coffee`) · About · Shop · Contact.<br>• The header pill "Subscribe" scrolls to `/#newsletter`.<br>• A 44 px round cart button sits left of it, with a hand-drawn icon and no icon library. | Owner answers |
| 2026-11-28 | **Owner (globe):**<br>• Drawn in code (d3-geo, flat design colors), one turn per 60 s, spinning left to right, tilted to center on 15°N.<br>• 12 orange dots (4 px core and 14 px 20% halo, as in the design) fade in over the last ~20° before the visible edge, and their halo pulses over 3.2 s.<br>• Mouse hover pauses the globe, but only over the planet itself (or the popup), not the corners of its square box. Clicking a dot turns it white and opens the popup at the design's fixed spot. The whole popup links to `/shop/[slug]`.<br>• Moving the mouse off the globe closes the popup and spinning resumes.<br>• Touch: tapping a dot pauses the globe and opens the popup; tapping outside or the close button (touch screens only) closes it. | Owner answers |
| 2026-11-28 | Globe accessibility and details:<br>• Each dot is a labeled button ("Tamale, Kenya"), and Tab reaches all 12.<br>• Focusing a dot on the far side rotates it into view; Enter opens the popup and Esc closes it.<br>• Mouse and touch use nearest-dot hit-testing with a 22 px radius, because Kenya and Uganda are only ~13 px apart.<br>• With reduced motion the globe is static and the pulse is off.<br>• Mobile: the globe sits under the text and the popup is centered over it. | Not in the design; A7/A8 |
| 2026-11-28 | The header (espresso) is shared by every page through the root layout. Below 1024 px the nav collapses into a disclosure panel; below 640 px "Subscribe" moves into it | The design has no mobile header |
| 2026-11-28 | Hero padding: 100 px top and 108 px bottom on desktop, with the globe at 552 × 552 (the design's frame is 552 × 559). On mobile, 40 / 64 | Keeps the design's positions within ~2 px on the 4 px scale |
| 2026-11-28 | **Owner:** homepage rebuilt to match the Figma exactly, section by section. All copy in English with the same meaning and roughly the same length (C2). The design's brand, product names and placeholders are replaced with made-up Brew & Bean content | The design is for a Serbian brand ("kafa®") |
| 2026-11-28 | Tablet and mobile layouts designed by us, per section, using these tokens | The Figma has desktop only |
| 2026-11-28 | Mobile type scale (B2) and section padding of 64 mobile / 80 tablet | Not in the design |
| 2026-11-28 | Gutters of 20 / 32 / min 48 px, container 1128 px | 156 px gutters only make sense at 1440 |
| 2026-11-28 | h2 line height standardized on 64 px | The design mixes 56 and 64 |
| 2026-11-28 | Focus ring: 2 px espresso on light surfaces, 2 px milk on dark and green, 2 px offset | Not in the design; ≥ 3:1 everywhere |
| 2026-11-28 | Hover: accent → `accent-strong`; muted and outline buttons get an 8% ink (or white, on dark) overlay; links underline; **no card lift** | No hover states in the design, and no lift on the homepage (A7) |
| 2026-11-28 | Semantic colors: success = accent, error = `#9E3B26` (new), warning = caramel fill with espresso text, info = espresso | A5 requires them; none in the design |
| 2026-11-28 | Newsletter body text at 85% white instead of 70% | 70% fails AA (3.6:1) on `#507047` |
| 2026-11-28 | Caramel is never used as text on light surfaces; stars get `aria-label="Rated 5 out of 5"` | Caramel on oat is 1.7:1 |
| 2026-11-28 | Shadows derived from the hero popover's blur; overlay backdrop is espresso at 60% | Only one shadow exists in the design |
| 2026-11-28 | Chips are pills; textareas use the card radius; price is 600 weight with tabular numbers | Not in the design |
| 2026-11-28 | Motion: 200 ms crossfade or slide for tabs, accordion and carousels; no autoplay | The design is static; A7 limits |

---

## Part C — How we build it

### C1. Scope

- **Homepage:** all 8 Figma sections rebuilt to match the design at 1440, translated to English, with responsive tablet and mobile versions.
- **Shop, product modal and page, About, Contact, cart, chat widget:** designed by us from Part B (A12, A9, A10). The Figma has no designs for them.

### C2. Translation and content rules

1. All copy in **US English**. The brand is **Brew & Bean** everywhere the design says "kafa", "Naša Kafa" or "Kafa".
2. **Same meaning, roughly the same length.** Aim for about ±15% of the original character count per text block, so headings and paragraphs wrap like the design. Don't translate word for word.
3. **Placeholders become real content.** "OVERLINE", the "Lorem" footer column, "Fourth ingredient", repeated filler paragraphs and the Kenya outline used for every country all get made-up content that fits the PRD.
4. **The design's coffees** (Tamale, Oruro, 1906, Ipanema, Varadero) are replaced by products from our catalogue (PRD 8.1). Each product's origin decides which country silhouette or map highlight it gets.
5. **Made-up facts stay consistent.** Anything that touches store facts (products, prices, shipping, policies) comes from the business folder (Tech.md 4), never from text hard-coded in a component. Marketing copy (claims, recipe, quotes) can live with the section, but must not contradict the knowledge content.
6. The English copy for each section is proposed when that section is built, and the owner approves it in the section review.

### C3. Workflow for each section

1. The owner names the next section.
2. Re-read that section's Figma node (design details + screenshot) and **download its assets into `public/`** (`brand/`, `illustrations/`, `icons/`, `products/`). Figma's asset links expire after 7 days, and the owner's View seat has limited Figma API quota, so each node is read once.
3. Propose the English copy, the content mapping and the answers to that section's open decisions (C5). Blocking questions go to the owner before building.
4. **Build** the section as a server component in `components/home/<Section>.tsx`. Interactive parts (tabs, accordion, carousels, forms) are small client components. Use real flex and grid layout, never the Figma export's absolute positioning. Token utilities only (A2), semantic HTML and keyboard support (A8).
5. **Responsive:** match the Figma at 1440, then design 1024, 768 and 375 and record any new choices in B6.
6. **Verify:** run the dev server and compare a 1440 screenshot with the Figma screenshot. Check 375, 768, 1024 and 1280 for overflow; check keyboard, focus and contrast. Run `npm run lint` and `npm run build`.
7. The owner reviews, and then we move to the next section.

### C4. Build order

0. **Foundation** (before the hero): Poppins through `next/font`, Part B tokens in `globals.css` `@theme` (remove the starter dark-mode block), `Container`, `Button` / `IconButton`, `Eyebrow` and `SectionIntro`, root layout landmarks, and the starter page cleared.
1. Header + Hero
2. Coffee range (segmented switch + map + stats) and "Our selection" cards
3. Why Brew & Bean (3 features)
4. Packaging (accordion + photo)
5. Recipe (step carousel)
6. Testimonials (carousel)
7. Newsletter
8. Footer
9. Then the rest of the site, following the PRD milestones: Shop, product modal and page, About, Contact, cart, chat.

### C5. Section map

| # | Figma node | Section | Interactive parts | Proposed content mapping | Open decisions |
|---|---|---|---|---|---|
| 1 | `18:427` | Header + Hero | **Built 2026-11-28.** Nav, Subscribe, cart button (no action until M5), spinning globe with 12 origin dots and a popup | Eyebrow "One-of-a-kind coffee" · h1 "Exotic flavors in your cup" · CTA "Browse all coffee" → `/shop` · popup label "Country of origin" | — (see B6) |
| 2 | `19:825` | New flavors + Our selection | **Built 2026-11-28.** Segmented tabs with a sliding panel, ring meters, hover/tap-to-zoom scrollable cards, "All coffee" → `/shop` | Tamale (Kenya) and Oruro (Rwanda) as new flavors; cards for 1906, Ipanema and Varadero | — (see B6) |
| 3 | `24:71` | Why Brew & Bean | **Built 2026-11-28.** Fade-up on scroll only | Eyebrow "Why Brew & Bean" · h2 "Experience what makes our coffee unique" · Quality bean selection · Compostable packaging · Rare single origins | — (see B6) |
| 4 | `24:103` | Packaging | **Built 2026-11-28.** Accordion, one item always open, +/− morph | Eyebrow "Our packaging" · h2 "Kept fresh in 100% compostable packaging" · Eco-friendly · Zero toxic residue · Protects air and soil · Low emissions | — (see B6) |
| 5 | `24:180` / `34:847` | Recipe | **Built 2026-11-28.** Clickable step circles with a gliding fill, sliding step text, prev/next, swipe | Caramel macchiato made with **Ipanema** (the milk-friendly Brazilian): 4 ingredients, 5 steps | — (see B6) |
| 6 | `24:762` | Testimonials | **Built 2026-11-28.** Prev/next and swipe, 3 sliding reviews, gliding progress line | 3 made-up quotes and names, 3 owner-supplied photos | — (see B6) |
| 7 | `24:805` | Newsletter | **Built 2026-11-28.** Email form (UI demo: fake sending state + toast, nothing sent) | Translated copy | — (see B6) |
| 8 | `24:815` | Footer | **Built 2026-11-28.** Links, social buttons | Explore: Our Coffee · About · Shop. Help: Shipping & returns · Privacy policy · Contact | — (see B6) |

### C6. Things to take into account

- **Logo:** done. "brew & bean®" in the exact style of the "kafa®" logo (B6). The footer reuses `Logo` in ink.
- **Product photos:** the 5 design bags (still printed with "kafa®") are in `public/products/`. The other 7 coffees reuse them for now (PRD open item).
- **Data before M2:** the owner approved creating all 12 product files now (2026-11-28). M2 reviews them and adds the knowledge content.
- **Desktop-only design:** every section needs our own tablet and mobile layout, including a mobile menu for the header.
- **Accessibility gaps in the design:**
  - Tabs use `role="tablist"`.
  - The accordion uses buttons with `aria-expanded`.
  - Carousels get labeled buttons and a polite live region, with no autoplay.
  - The newsletter field shows only an "Email" placeholder, so it gets a visually hidden label. Matching the design means bending A8's visible-label rule here; owner to confirm.
- **Icons we need that the design lacks** (cart, close, menu, chat, send, remove): **owner chose hand-drawn SVGs** at a 1.5 px stroke in `components/ui/icons.tsx`, so there's no icon library.
- **PNG icons:** the chevrons and +/− are PNGs in the Figma. We use them as delivered unless the owner approves SVG equivalents.
- **Performance:** check the size of the globe, map and moka pot SVGs after download; optimize or lazy-load anything heavy below the fold. Product photos go through `next/image`.
- **Fonts:** Poppins, Latin subset only.
- **Figma access:** a View seat on the Starter plan has a small API quota. Read each section once and keep the screenshots for comparison.
