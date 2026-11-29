# C3: Widget shell and conversation

> Roadmap: [../Chat-roadmap.md](../Chat-roadmap.md) · Needs: C2 · Next: C4

## Goal

The chat widget on every page:
- launcher, page-aware greeting, chat window, streaming replies;
- every system state, 24-hour persistence, cross-tab sync;
- accessibility, desktop panel and full-screen phone layout.

This milestone renders **text replies and notices**. The reducer already stores every event type, but product cards, the cart chip, the lead card and follow-up chips are drawn in C4.

## Read first

- UI-rules **A10** (widget spec), A7 (motion), A8 (accessibility), Part B tokens. Tech sections 5, 7.2, 7.3 and 11. PRD 4.2.
- How the site already does things:
  - `lib/cart-store.ts`: an external store, `useSyncExternalStore`, safe storage, `storage`-event sync;
  - `components/cart/CartProvider.tsx` and `CartDrawer.tsx`: a native `<dialog>` with `useDialog`;
  - `components/ui/useDialog.ts`, `components/ui/Button.tsx`, `components/ui/icons.tsx`, `components/ui/Toast.tsx`;
  - `components/layout/HideOnCheckout.tsx` (`useIsCheckout()`), `lib/chat-events.ts` (`OPEN_CHAT_EVENT`).
- Next docs: `02-guides/lazy-loading.md` (`next/dynamic`), and the client/server component boundaries guide.

## Scope and files

### 1. Mounting
- **`app/layout.tsx`:** render `<ChatWidget {...getChatWidgetProps()} products={…names and slugs…} />` inside `CartProvider`, after `{modal}`. The data comes from the server, as with `CartProvider`.
- **`components/chat/ChatWidget.tsx`** (client):
  - Returns null when `useIsCheckout()` is true.
  - Renders the launcher and greeting.
  - Loads `ChatWindow` with `dynamic(() => import("./ChatWindow"), { ssr: false })` on first open or when the greeting appears.
  - Listens for `OPEN_CHAT_EVENT` (the Contact page's "Chat with Mila").

### 2. `lib/chat/store.ts` (client store)
- localStorage key `bb:chat:v1`:
  ```ts
  { v: 1, updatedAt, messages, ui: { open, greeted, unread }, mode, limit }
  ```
- **Expiry:**
  - If `now - updatedAt > persistenceHours`, the store starts fresh. The expiry slides, renewing with each message.
  - A corrupt or unknown version also means a fresh start.
- **Storage access:** try/catch on every read and write. With storage blocked it still works, in memory only.
- **Tab sync:** other tabs follow through the `storage` event, the same pattern as `cart-store.ts`. A tab that is streaming ignores incoming snapshots until its turn ends, then merges by message id.
- **Messages:**
  - user: `{ id, role: "user", text, createdAt }`
  - assistant: `{ id, role: "assistant", parts: Part[], suggestions?, source: "ai" | "fallback", status: "streaming" | "done" | "error" }`
  - `Part` = `text` | `products` | `cart_add` | `lead` | `notice`, kept in arrival order. A new `text` event after a non-text part starts a new text part.

### 3. `lib/chat/client.ts`
`sendTurn(text)`:
1. Append the user message.
2. Build the request from the store: text history, `notes` from the parts (C4 fills these in), the new user message, and `context` (`location.pathname` plus `cart-store.getSnapshot()`).
3. `fetch("/api/chat", { method: "POST", signal })`.
4. Iterate `readNdjson` and dispatch each event to the reducer:

   | Event | Reducer effect |
   |---|---|
   | `text` | append to the current text part |
   | `products`, `cart_add`, `lead_draft` | push a part |
   | `suggestions` | set the message's suggestions |
   | `mode` | set the mode |
   | `limit` | set the limit state and add a notice part |
   | `error` | set status `error`, keep the partial text |
   | `done` | set status `done` |

5. Map responses that arrive before the stream: 400, 403 (`verifyFailed`) and 429 (rate or session, with `retryAfter`).
6. **Timeout:** abort after `requestTimeoutMs` with no event, which ends the turn in the error state.
7. **Retry** resends the last user message: it removes the failed assistant message and doesn't count twice on the client.
8. **Offline** (`navigator.onLine` and its events): a notice appears and sending is disabled until the connection is back.
9. **Simulate header (dev only):** `x-chat-simulate: error | rate | session | budget | fallback | slow`. The route honors it only when `NODE_ENV === "development"`. Add that branch to `app/api/chat/route.ts`, so every state can be shown without real failures.

### 4. Components (`components/chat/`), per UI-rules A10
- **Launcher:**
  - 56 to 64 px circle, bottom-right (24 px from the edges on desktop, 16 px on phones).
  - Mila's avatar, `aria-label="Chat with {bot.name}"`.
  - Unread dot when `ui.unread`. C4 sets it; render it here.
- **GreetingBubble:**
  - Appears after `greetingDelayMs`, at most once per chat session (`ui.greeted`), and never if the chat has been opened.
  - Text from `bot.greetings`:
    - `product` on `/shop/<slug>`, with the product name;
    - `shop` on `/shop`;
    - `default` everywhere else.
  - 24 to 32 px avatar, dismiss "×" with an accessible label; clicking the text opens the chat.
  - Fade and slide up. No focus steal, no aggressive announcement.
- **ChatWindow** (`<dialog data-chat>`, labelled by the header name):
  - **Header:** avatar, name, the status line from `bot.status` (`fallback` in quick answers mode), Minimize, and Close. Close opens an inline confirm: "Start a new chat? This clears the conversation." with Start over and Cancel.
  - **MessageList:**
    - Auto-scrolls to new content unless the visitor has scrolled up; a "jump to latest" control appears when not at the bottom.
    - A visually hidden polite live region announces each **completed** assistant message, not every token.
  - **MessageBubble:**
    - Mila: left, neutral surface, avatar on the first message of a group.
    - Visitor: right, `bot-accent` bubble with checked contrast.
    - Long words and URLs wrap.
  - **Before the first visitor message:** the welcome message (client-only, never sent) and **StarterChips** (3 or 4).
  - **TypingIndicator:** from send until the first `text` event. With reduced motion it is the static text "Mila is typing…".
  - **Composer:**
    - textarea that grows to about 4 lines;
    - Enter sends, Shift+Enter adds a line;
    - Send button with `SendIcon`;
    - character counter near the limit;
    - when disabled, a visible reason is always shown (limit, offline, sending).
  - **SystemNotice:** one component for error (+ Retry), rate limited (countdown from `retryAfter`), session cap (Contact page button link), budget, verify failed and offline.
  - **Footnote:** `bot.footnote` in `small`.
- **`lib/chat/markdown.tsx`:** a small safe renderer that outputs React nodes:
  - bold, italic, bullet and numbered lists, line breaks and links;
  - never raw HTML, no headings or images;
  - internal links (`/…`) use a plain `next/link` with `scroll={false}`, **not `HashLink`**, so a product link opens the product modal over the page;
  - external links must be `https:` and open in a new tab with `rel="noopener noreferrer"`;
  - half-streamed Markdown (an unclosed `**`) must not break the layout.

### 5. Window mechanics
- **Desktop** (≥ 640 px): `dialog.show()`, a non-modal floating panel of about 384 × 600 px, capped to the viewport minus margins, with `radius-card` and `shadow-raised`. The page stays usable.
- **Phones:** `dialog.showModal()`, full screen:
  - `100dvh`, safe-area insets respected;
  - the composer stays above the on-screen keyboard (check iOS Safari);
  - the focus trap and Esc come from the native modal.
  - On a breakpoint change while open, close and reopen in the right mode.
- **Global scroll lock** in `app/globals.css`: change `html:has(dialog[open])` to `html:has(dialog:modal)`, so the desktop chat doesn't lock the page. Re-check that the cart panel and the product modal still lock scrolling.
- **Hide the chat** while another modal is open: `html:has(dialog:modal:not([data-chat]))` hides the launcher, greeting and window. Together with `useIsCheckout()` that covers checkout, the cart panel and the product modal.
- **Focus:**
  - Opening moves focus to the composer.
  - Minimize and close return focus to the launcher.
  - Esc minimizes on desktop.
- **Toast on phones:** lift `components/ui/Toast.tsx` above the launcher so the two never overlap.

### 6. Assets
- **`public/brand/mila.svg`:**
  - round, friendly, simple and illustrated in the brand palette, so she doesn't read as a real person;
  - legible at 32 px;
  - draw **two or three options** for the owner to choose from;
  - `bot.avatar` in config points to the chosen one.
- **Icons:** add `ChatIcon`, `SendIcon` and `MinimizeIcon` to `components/ui/icons.tsx`: hand-drawn, 1.5 px stroke, `currentColor`, `aria-hidden`, like the existing icons.

## Reuse

- The `cart-store.ts` store pattern and the `CheckoutView.tsx` hydration flag (`useSyncExternalStore(subscribeNothing, () => true, () => false)`).
- `Button` (`sm`), `SpinnerIcon`, `CloseIcon`, `AlertIcon`, `ArrowRightIcon`.
- Tokens: `bot-accent`, `surface`, `radius-card`, `radius-sm`, `shadow-raised`, `animate-pop-in`, `animate-fade-in`, and the reduced-motion rule.
- `readNdjson` and the event types from `lib/chat/protocol.ts` (C2).

## Out of scope

- Rendering product cards, the cart chip, the lead card and follow-up chips, and setting the unread flag (C4).
- Server-side limits beyond C2's (C5).
- Quick answers content (C6); here only the status line and notice switch on `mode`.

## Done when

- [x] A full text conversation works at 1440 and 375 px:
  - typing indicator, then streaming, then done;
  - Markdown renders;
  - links to `/shop/<slug>` open the product modal.
- [x] The conversation survives navigation and reload, and is gone after 24 h (simulate by editing `updatedAt`).
- [x] Two tabs stay in sync.
- [x] Blocked storage (private window) still allows chatting.
- [x] The greeting follows its rules (delay, once, never after opening, page-aware text, dismiss).
- [x] Every state can be shown through `x-chat-simulate`, and the composer never stays disabled without a reason.
- [x] The launcher and window are hidden on `/checkout`, while the cart panel is open and while a product modal is open. They come back afterwards.
- [x] Phone: full screen, with the composer above the keyboard (checked at 375 px in desktop Chrome; the on-screen keyboard on a real iPhone is for the owner to confirm).
- [x] Desktop: the page still scrolls with the chat open. The cart and product modal still lock scrolling.
- [x] Keyboard-only pass: open, type, send, minimize, start over, close; focus is always visible and goes back to the launcher.
- [x] First load ships only the launcher (check that the `ChatWindow` chunk loads on demand).
- [x] Unit tests:
  - store (expiry, corrupt data, version, blocked storage);
  - reducer event sequences (normal turn, error mid-stream keeps the partial text, limit, retry);
  - Markdown renderer (allowed and blocked syntax, unsafe links).
- [x] `npm run lint`, `npm run build` and `npm test` pass.

## Owner review

Share:
- screenshots of the launcher, greeting, window (desktop and phone) and each system state;
- the avatar options to choose from;
- all new UI copy.
