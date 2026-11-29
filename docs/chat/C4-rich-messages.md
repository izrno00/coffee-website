# C4: Rich messages and actions

> Roadmap: [../Chat-roadmap.md](../Chat-roadmap.md) · Needs: C3 · Next: C5

## Goal

Make Mila useful, not just chatty. This milestone adds:
- product cards with Add to cart and View;
- cart changes she makes when asked, with Undo;
- the lead confirmation card with inline editing and a demo send;
- follow-up chips;
- the unread badge.

Everything the visitor does with these parts goes back into the conversation as website notes, so Mila knows what happened.

## Read first

- UI-rules A10 (product card in chat, lead confirmation card), A9 (buttons, inputs), A8, A11 (copy voice). PRD 3.3, 4.3, 4.5 and scenarios 1, 5, 10, 11, 12. Tech 6 (cart), 7 and 9.
- Code:
  - `components/cart/CartProvider.tsx` (`addToCart`, `setQuantity`, `removeFromCart`, `openCart`);
  - `lib/cart-store.ts`;
  - `lib/leads.ts` (`sendLead`, `EMAIL_PATTERN`, `Lead`);
  - `components/contact/ContactForm.tsx` (validation, honeypot, sending states to mirror);
  - `components/shop/ProductCard.tsx` and `components/cart/CartLine.tsx` (thumbnail and price patterns);
  - `components/ui/useDialog.ts` (focus return).

## Scope and files

### 1. Cart without opening the panel (already exists)
`addToCart(slug, quantity, { openPanel: false })` in `components/cart/CartProvider.tsx` already does this (owner, 2026-11-29). It returns how many bags were actually added. With `openPanel: false`:
- the badge updates and the cart panel stays closed;
- a normal add is announced in a polite live region;
- a full line (already at the cap) shows a "Cart limit reached" toast.

Use the returned count for the card and chip states. While the chat is open, the card or chip already says when a line is full, so check with the owner whether the toast should also show. On phones it would sit under the full-screen chat.

### 2. `ChatProductCard` (`products` part)
- A compact horizontal card:
  - about 64 px thumbnail (`next/image`, proper `sizes` and `alt` "Name, 250 g bag");
  - name;
  - origin · roast;
  - price (`tabular-nums`).
- **Add to cart** (`Button` `sm`) adds one bag via `addToCart(slug, 1, { openPanel: false })`, then shows "Added ✓" for 1.5 s. At the line cap it says so instead.
- **View** is a plain `<Link href="/shop/{slug}" scroll={false}>`, which opens the product modal (the route is intercepted at the root). Don't use `HashLink`.
- 1 to 3 cards stack under the text that came before them; parts keep their arrival order.
- **Focus:** after the product modal closes, focus returns to the card's View link. `useDialog` skips returning focus while another `dialog[open]` exists (the chat), so handle it there or in the chat.

### 3. Cart changes from Mila (`cart_add` part)
- **Apply once.** The reducer applies the items with `addToCart(…, { openPanel: false })` the moment the event arrives. It stores `applied: true` and the previous quantities. A reload, tab sync or re-render must **never** add them again.
- **Chip:** "Added 2 × Tamale to your cart", using the actual added quantity and mentioning any cap.
  - **Undo** restores the previous quantities (`setQuantity`, or `removeFromCart` when the previous quantity was 0) and marks the part `undone`.
  - **View cart** calls `openCart()`. The chat hides while the cart panel is open (C3) and comes back after.

### 4. `LeadConfirmCard` (`lead` part)
- **Look:** distinct but on brand (a tinted surface or subtle border). Title "Ready to send to the team?" (copy for owner review). Rows for Type (`typeLabel`), Name, Email, Company (only when given) and Message.
- **Send** (primary) and **Edit** (secondary).
- **Edit** makes the fields editable inline:
  - visible labels;
  - name required, `EMAIL_PATTERN`, message required;
  - errors linked with `aria-describedby`.
  - Save returns to the summary rows.
- **Hidden honeypot** field, as in the Contact form.
- **Send** calls `sendLead({ businessName, type, topic: typeLabel, name, email, company, message, summary, source: "chat", botcheck })`.
  - With no Web3Forms key (the current setup) it fakes success after 600 ms. That is intended: leads only look sent (owner, 2026-11-29).
  - In development only, `lib/leads.ts` also logs the payload that would have been emailed (`console.info("[demo lead]", payload)`), so the owner can see the AI summary.
- **States:**
  - idle;
  - sending (spinner in the button, label kept, fields read-only);
  - sent (the card collapses to "Sent ✓ The team will reply {business.contact.responseTime}.");
  - failed (inline error and Retry, input kept).
- **Form mode:** the same component also renders an empty, editable form (`mode: "form"`). C6 uses it when Mila is in quick answers mode.

### 5. Website notes (what goes back to the server)
Extend the request builder from C3 so each assistant message sends `notes`:
- `products`: the slugs shown;
- `cartAdded` and `cartUndone`;
- `lead`: `shown`, `edited`, `sent` or `failed`.

The server (C2) renders these as `[Website note: …]` lines.

### 6. Follow-up chips
- They render under the **latest** assistant message only, once its turn is `done`.
- They are pills in the starter-chip style, 44 px tall targets.
- Clicking one sends its text as the visitor's message.
- They disappear as soon as a new message is sent.

### 7. Unread badge
If a reply finishes while the window is minimized or closed, set `ui.unread`; the launcher shows its dot (C3). Opening the chat clears it.

## Reuse

- `useCart()` and `cart-store.getSnapshot()`, `formatPrice` and `roastLabel` (`lib/business/format.ts`).
- `sendLead` and `EMAIL_PATTERN` (`lib/leads.ts`); the validation, error summary and sending patterns from `ContactForm.tsx`.
- `Button`, `CheckIcon`, `BagPlusIcon`, `SpinnerIcon`, `AlertIcon`.

## Out of scope

- New server tools or prompt changes (C2 owns the prompt; note any prompt issue for C7).
- Real email delivery (Web3Forms stays unset).
- Quick answers content (C6).

## Done when

- [ ] **Scenario 1:** cards appear, Add to cart works without opening the panel, the badge bumps, and View opens the modal. After closing it, focus returns to the card.
- [ ] **Scenario 5:** the conversation collects the details, the card appears, Edit and Save work, Send goes through sending to sent, and the next reply knows it was sent. In dev, the payload is logged.
- [ ] **Scenario 10:** "Add two Tamale to my cart" adds exactly 2 once. Reloading doesn't add more, Undo restores the cart, and a capped add says so.
- [ ] **Scenarios 11 and 12** work in the browser (the cart and page context reach the server).
- [ ] Follow-up chips appear, send on click and disappear after.
- [ ] The unread dot appears when a reply finishes while minimized.
- [ ] Everything works at 375 px (full-screen chat) and at 1440 px, by keyboard too.
- [ ] Unit tests: apply-once and Undo for `cart_add`; lead validation and state transitions; notes serialization.
- [ ] `npm run lint`, `npm run build` and `npm test` pass.

## Owner review

Share:
- screenshots of the product cards, the cart chip (normal, capped, undone), every lead card state and the follow-up chips, on desktop and phone;
- the lead card copy.
