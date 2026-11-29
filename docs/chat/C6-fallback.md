# C6: Quick answers mode (scripted fallback)

> Roadmap: [../Chat-roadmap.md](../Chat-roadmap.md) · Needs: C5 · Next: C7

## Goal

When the AI can't be used, Mila doesn't go dark. She switches to **quick answers mode**: scripted replies from the FAQ and the catalogue, with product cards, the lead form and a Contact link. The widget behaves exactly as usual; only the status line changes. AI mode comes back on its own when the AI is available again.

## Read first

- PRD 4.7 (quick answers mode) and 9, Tech 7.9 and 10.
- `business/brew-and-bean/knowledge/faq.md` (with the `match:` keywords) and the product frontmatter (C1).
- `claude-api` skill `shared/error-codes.md`: which errors mean "unavailable" (auth, permission, billing or spend limit) and which are transient (rate limit, overloaded, 5xx, connection).

## Scope and files

### 1. When quick answers mode is used (`lib/chat/engine.ts` / route)

| Cause | Behavior |
|---|---|
| `ANTHROPIC_API_KEY` missing | Fallback, no API call |
| Spend guard tripped (C5) | Fallback, no API call |
| `CHAT_SESSION_SECRET` missing in production (C5) | Fallback |
| Auth, permission or billing error from the API (including the Console $5 cap) | Fallback for this turn, plus an "AI unavailable" flag in the limit store for 10 minutes, so we don't hammer the API. The flag expires and AI mode is tried again |
| Transient error (429, 5xx, overloaded, connection) | **Not** fallback: a retryable `error` as today |

If the failure happens after some AI text was already streamed, end that turn with an `error` (Retry). Don't mix AI text and scripted text in one reply.

### 2. `lib/chat/fallback/` (pure functions, unit-tested)
- **`normalize(text)`:** lowercase, strip punctuation and accents, light stemming (plural "s"), drop stopwords.
- **`matchFaq(text)`:**
  - Score each FAQ entry by token overlap with its question plus its `match:` keywords; keywords weigh more.
  - Return the best entry over a confidence threshold, tuned with the golden tests.
- **`recommend(text)`:**
  - Score products from frontmatter using keyword groups:

    | Visitor words | Matches |
    |---|---|
    | fruity, berry, citrus, floral, bright, tea-like | light roasts and fruit notes |
    | chocolate, nutty, caramel, sweet, smooth | medium and medium-dark |
    | strong, bold, dark, smoky | dark |
    | milk, latte, cappuccino, flat white | `milkFriendly` |
    | decaf, caffeine, sleep, pregnant | decaf |
    | espresso, moka, french press, pour-over/V60, aeropress, cold brew | `brewMethods` |
    | beginner, new to coffee | a forgiving medium |
    | gift | `isNew`, `featured` |

  - Ties are broken by `order`. Return 1 or 2 slugs, plus a templated line using each product's `summary`.
- **`intent(text)`**, checked in this order:
  1. Lead: wholesale, café, office, bulk, gift order, custom, callback, call me, "talk to a human".
  2. Recommendation: taste or method words, plus "recommend", "suggest", "which coffee".
  3. FAQ match.
  4. Greeting or small talk.
  5. Unknown.
- **`fallbackTurn(messages, context)`** returns the event list:
  - `mode: "fallback"` first;
  - the reply text in 3 or 4 `text` chunks with tiny delays (under 300 ms in total), so it feels like the AI;
  - `products` when recommending;
  - `lead_draft` with `mode: "form"` (empty, editable fields; C4's card) for lead intents;
  - `suggestions`: 2 or 3 related FAQ questions, or the starters;
  - `done`.

### 3. Copy (all in `config.json` → `bot.fallback`, for owner review)
- **One-time intro**, on the first fallback reply of a session: "I'm on quick answers right now, so I can help with the most common questions. For anything else, the team is one message away." (draft)
- **Unknown or off-topic:** an honest "I can only answer common questions right now", a Contact page link and an offer to fill in the lead form.
- **Greeting and small talk:** 2 or 3 short variants, chosen deterministically from a hash of the message text, not randomly, so tests are stable.
- Fallback replies are **English only** (the FAQ language). Say so in the intro if the visitor wrote in another language.

### 4. Widget
- The status line switches to `bot.status.fallback` while the latest `mode` event says `fallback`, and back on the next `mode: "ai"`.
- Quick answers messages use the same bubbles and parts. Nothing else changes in the UI.

## Reuse

- `getFaqEntries()` and `getProducts()` (C1); C2's protocol and engine; C4's lead card (`mode: "form"`) and product cards; the C5 limit store for the 10-minute flag.

## Out of scope

- AI prompt changes (C7).
- Translating quick answers.

## Done when

- [ ] **Golden tests:** every FAQ question plus 2 paraphrases each reaches the right entry. Off-topic prompts (poem, code, trivia) don't match an FAQ entry. The recommendation cases return sensible slugs (fruity light → Tamale or Guji Morning; milk and no bitterness → Ipanema or Varadero; caffeine-sensitive → Decaf Swiss Water).
- [ ] With `ANTHROPIC_API_KEY` unset, PRD scenarios 1 to 9 behave sensibly in the browser:
  1. cards
  2. sour coffee
  3. UK shipping
  4. espresso machines
  5. lead form, then Send
  6. polite decline
  7. limits still apply
  8. phone
  9. health answer with the disclaimer
- [ ] Putting the key back returns AI mode without a restart, once the 10-minute flag has expired. For the test, allow a dev override such as `x-chat-simulate: fallback`.
- [ ] A simulated transient error still shows Retry, not quick answers.
- [ ] `npm run lint`, `npm run build` and `npm test` pass.

## Owner review

Share:
- the fallback copy;
- transcripts of scenarios 1 to 9 in quick answers mode;
- the list of FAQ questions with their match keywords.
