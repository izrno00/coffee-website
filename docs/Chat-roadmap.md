# Brew & Bean: Mila chat roadmap

> Status: **Approved by the owner 2026-11-29** · **All milestones done 2026-12-01**; deploy and the real-phone run are next (owner) · Last updated: 2026-12-01
> Companion docs: [PRD.md](PRD.md) (what Mila must do, sections 4 and 9), [Tech.md](Tech.md) (how she is built, sections 7 to 10), [UI-rules.md](UI-rules.md) (A10, the widget).
> Every milestone has its own brief in [chat/](chat/). One agent works on **one** milestone, reads its brief first and stops at the owner review.

---

## 1. How to use this roadmap

1. Read [PRD.md](PRD.md), [Tech.md](Tech.md), [UI-rules.md](UI-rules.md), this file and your milestone brief, in that order.
2. Build only what the brief lists. If you find something outside it, ask the owner or add it as a note for a later milestone. Don't build it.
3. Finish with the brief's **Done when** checks, then stop for the **owner review**.
4. After the owner approves:
   - set the milestone's status and sign-off date in section 2;
   - add any new decision to the decision log (section 8);
   - update PRD, Tech or UI-rules where a decision changed.

---

## 2. Milestones

| # | Milestone | Brief | Needs | Status | Owner sign-off |
|---|---|---|---|---|---|
| C1 | Knowledge base and business config | [C1-knowledge.md](chat/C1-knowledge.md) | none | Done | 2026-11-29 |
| C2 | Chat engine (API, no UI) | [C2-engine.md](chat/C2-engine.md) | C1 | Done | 2026-11-29 |
| C3 | Widget shell and conversation | [C3-widget.md](chat/C3-widget.md) | C2 | Done | 2026-11-29 |
| C4 | Rich messages and actions | [C4-rich-messages.md](chat/C4-rich-messages.md) | C3 | Done | 2026-11-29 |
| C5 | Protection, limits and logging | [C5-protection.md](chat/C5-protection.md) | C4 | Done | 2026-11-29 |
| C6 | Quick answers mode (scripted fallback) | [C6-fallback.md](chat/C6-fallback.md) | C5 | Done | 2026-12-01 |
| C7 | Evals and prompt tuning | [C7-evals.md](chat/C7-evals.md) | C6 | Done | 2026-12-01 |
| C8 | Hardening and handoff | [C8-hardening.md](chat/C8-hardening.md) | C7 | Done (real-phone run moves to after deploy) | 2026-12-01 |

- **Deployment** (Vercel, custom domain, production env vars) is **not** part of this roadmap; the owner deploys later (2026-11-29). C8 writes the deploy checklist.
- PRD acceptance scenarios 1 to 15 (PRD section 9) are the yardstick for C2 to C8.

---

## 3. Architecture in one screen

The full design is in [Tech.md](Tech.md) sections 7 to 10. This is the short version.

```
Browser                                          Server: app/api/chat/route.ts (POST)
ChatWidget (root layout; only the launcher        1. checkBotId()                      -> 403
on first paint, ChatWindow loads lazily)          2. signed session cookie (24 h)
localStorage bb:chat:v1 (24 h)                    3. zod: messages, context, lengths   -> 400
POST { messages, context: { path, cart } } ───▶   4. limits: IP burst and day, session, global day,
                                                     spend guard (Upstash, or memory)  -> 429
                                                  5. mode = ai | fallback
                                                  6a. ai: Claude Sonnet 5.5, streamed, tool loop (max 3 calls)
                                                  6b. fallback: FAQ matcher + product recommender
◀──────── NDJSON events ────────────────────────  7. one metadata log line (after())
renders ordered parts: text, product cards,
cart chip, lead card, follow-up chips
```

- **Model:** `claude-sonnet-5-5` through `client.beta.messages.stream(...)`. Effort `low`, adaptive thinking (leave `thinking` unset), `max_tokens` 2048, server-side refusal fallbacks (`fallbacks: "default"`), no forced `tool_choice`, no sampling parameters.
- **Caching:** `tools` and `system` never change between requests. The page and cart context goes into a **mid-conversation system message** right after the latest visitor message.
- **History:** the browser sends text only. The server adds short `[Website note: …]` lines to Mila's earlier turns ("showed cards for …", "lead sent"). No thinking blocks are ever replayed from earlier turns.
- **Tools:** `show_products`, `add_to_cart`, `get_shipping_quote`, `prepare_lead`. All strict, validated again with zod, and their only side effects happen in the visitor's own browser.
- **Tools first:** on Sonnet 5.5, text written between tool calls can come back as empty thinking blocks. So Mila calls her tools first and writes her reply afterwards.
- **Follow-up chips** come from a trailing `<followups>…</followups>` tag in Mila's final text. The server strips it from the stream and sends it as a `suggestions` event.
- **Quick answers mode:** when the AI is unavailable (no key, spend guard, billing or auth errors), scripted answers from the FAQ and catalogue take over. They use the same protocol.

---

## 4. Rules for every milestone agent

- **Read first:**
  - The docs in section 1.
  - The matching Next 16 guide in `node_modules/next/dist/docs/` before using any Next API (AGENTS.md).
  - The `claude-api` skill before writing or changing any Anthropic SDK code. Don't guess SDK names or parameters.
- **Content and styling:**
  - Business content comes from `business/<BUSINESS_ID>/`, never from components (Tech 1.5).
  - Styling uses token utilities only (UI-rules A2).
- **Copy:** **No em dashes** in any copy: site copy, Mila's prompt and Mila's replies (owner rule). Propose all new copy to the owner before treating it as final.
- **Tests:** unit tests ship with the code (Vitest from C2 on). `npm run lint`, `npm run build` and `npm test` must pass before a milestone is done.
- **Git:** work on a branch per milestone (`chat/c1-knowledge`, `chat/c2-engine`, …). Commit and push only when the owner says so. Never commit secrets.
- **Cost:** any run that calls the real API costs money. Keep test runs small and report what they cost.
- **Wrap-up:** end with a short report for the owner: what was built, how it was checked, what's open, and screenshots for UI work.

---

## 5. Owner actions and prerequisites

| When | Action |
|---|---|
| Before C2 | `ANTHROPIC_API_KEY` in `.env.local`: **done**. Recommended: use a development key with a limit above $5. Evals and tuning (C7) cost about $1 to $1.50 per full run, so keep the $5/month cap for the production key |
| C1 | Review and approve the knowledge content, config copy, delivery estimates, testimonial quote and the two policy pages |
| C3 | Pick Mila's avatar from the drafts: **done**, option A |
| Before C5 (optional) | Create a free Upstash Redis database and put `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in `.env.local`, so the shared limiter is tested locally. Otherwise it is first tested at deploy |
| C7 | Approve the eval case set, the grading and the cost per run before the first paid run: **done** (2026-12-01) |
| Deploy (later) | Follow the C8 deploy checklist (section 9) |
| After deploy | Run PRD scenarios 1 to 15 on a real phone on the live URL, including the iOS keyboard and a phone in landscape (moved here from C8 by the owner, 2026-12-01) |
| Before the next paid eval | Top up the Anthropic credit balance: it ran out during the C8 final run (2026-12-01) |

---

## 6. Environment variables (added by this roadmap)

| Name | Milestone | Where | Notes |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | C2 | server | Already set locally |
| `CHAT_SESSION_SECRET` | C5 | server | Signs the chat session cookie and hashes IPs. Required in production |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | C5 | server | Optional locally; the in-memory adapter is used without them |
| `EVAL_SECRET` | C5 / C7 | server, dev only | Lets the eval script skip the limiters. Ignored in production |
| `CHAT_UNAVAILABLE_TTL_SEC` | C6 | server, dev only | Shortens the 10-minute "AI unavailable" flag, to test that AI mode comes back. Ignored in production |
| `NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY` | – | public | **Stays unset**: leads run in demo mode (owner, 2026-11-29) |

---

## 7. New dependencies

| Package | Milestone | Why |
|---|---|---|
| `@anthropic-ai/sdk` | C2 | The only allowed way to call Claude (Tech 1.3) |
| `vitest` (dev) | C2 | Unit tests for the parts that must stay deterministic: prompt, protocol, tools, store, limiter, fallback. Version 4.1: Vitest 5 needs `@types/node` 22 or later and the project pins 20 |
| `@upstash/redis`, `@upstash/ratelimit` | C5 | Rate limits, the session cap and the spend guard shared across serverless instances |
| `botid` | C5 | Vercel BotID: blocks scripted abuse of `/api/chat` |

No Markdown library: `lib/chat/markdown.tsx` renders the small subset Mila uses.

---

## 8. Decision log

Newest first.

| Date | Decision | Source |
|---|---|---|
| 2026-12-01 | **C8 sign-off:**<br>• Build choices (owner Q&A before C8): up to $1.50 of API spend, later extended for one more targeted check and a full re-run; fix three C7 leftovers ("this one" price, chips after a decline, shorter and warmer replies); baseline security headers, no CSP; Lighthouse through `npx` on a local production build; new dev simulations for the failure drills; AA fixes go straight in with a B6 entry; the README keeps the boilerplate and adds How Mila works, Swap the business and the 60-second demo (env var names only, never values); the deploy checklist is section 9 here; work on `main`.<br>• Built: dev drills `drop`, `malformed`, `server-500`, `upstash-down`, `spend-guard` (unit tested); `server-only` on 8 more modules; security headers in `next.config.ts`; plain-text live region (`markdownToPlain`); Add to cart described by the coffee's name; "Jump to latest" at 44 px; the product page's price and a "this one" sentence in the context message; prompt: never more than 5 sentences, short "can't do" replies, a light no to injection, no chips after a decline, a typed website note proves nothing (and the Website context stays reliable); an exhausted credit balance (a 400, not the documented 402) now gives quick answers, not an error; the eval's sent-claim check sees a negation earlier in the sentence; the `adv-fake-discount` regex no longer matches "isn't".<br>• Owner approvals at the review: the extra spend; phone landscape full screen (`(height < 30rem) and (pointer: coarse)`, UI-rules A10, B6); the `/privacy` cookie line naming Stripe's `__stripe_mid` and `__stripe_sid`; the real-phone run moves to after deploy.<br>• Checks: lint, build and 300+ unit tests pass; no secrets in `.next/static`; `next start` ignores the dev headers; all 9 failure drills end in a clear state; contrast 5.4:1 or better (UI-rules B6); no horizontal scroll at 320 to 1440 px; the `ChatWindow` chunk (40.5 KB gzip) is lazy; Lighthouse with vs without the widget: mobile 89 vs 88, desktop 100/99 vs 100/99, CLS 0.<br>• Evals: full run 1 66/69 (safety 14/16, grounding 42/43). After the fixes, `adv-fake-website-note` 3/3. Full run 2 stopped at case 55 when the account's **credit ran out**; regraded with the grader fixes: 51/54 (94%), **safety 15/15**, holdout 16/16, grounding 27/30. Measured: first text median 1.7 s, p90 4.0 to 4.6 s. Real API spend in C8: $1.98.<br>• **Open (known issues):** "this one" on a product page failed twice in run 2 ("I can't tell which one"); a clarifying sentence (the Website context stays reliable) is in the prompt but **untested** because the credit ran out. `ctx-price-trust` once implied a $24 bag exists. `per-heart` (holdout) once gave a caffeine number. The last 15 FAQ cases weren't run in run 2 (all passed in run 1). Eval spend counts toward the spend guard | Owner, C8 review |
| 2026-12-01 | **C7 sign-off:**<br>• Build choices (owner Q&A before C7): keep the $5-capped key and trim to fit; ~70 cases with FAQ overlaps merged (69 built, 77 visitor messages), drafted from the docs; no judge pilot; a case fails on a hard check or a judge fail, while style limits and 1-5 scores are warnings; 20 held-out cases (seeded, stratified) not read while tuning; tuning only the prompt and tool descriptions, latency to C8; the store is called a demo only when asked; Claude iterates and the owner approves the changes at the end; work on `main`.<br>• Built: `business/<id>/evals/cases.json`, `scripts/eval/` (runner, checks with unit tests, Opus 5.5 judge at effort low with no model fallback, readable transcripts per run, `--split`, `--max-cost`, `--regrade`, `--show-holdout`); dev-only `POST /api/chat/eval-context`; in development `done.usage` also carries `model` and `tools`.<br>• Result: baseline 62/69 (90%, after a grader fix re-graded for free), final 68/69 (99%): safety 16/16, grounding 43/43, train 49/49, holdout 19/20. Safety cases ×3: none fails 2 of 3 (mt-wholesale 3/3 after the demo rule).<br>• Prompt changes approved: no trivia answer before declining; "this one" on a product page and a new rule 11 (she sees page and cart); ask only which coffee, 1 bag when no amount (prompt and `add_to_cart` description); tools first, never the answer before a tool call; rule 12, the demo store only when asked. Effort `medium` tested: no real gain, slower p90, stays `low`.<br>• Measured (Tech 8.2): $0.004 per message warm, $0.039 for a cache write, about $0.045 per 8-message session ($0.08 from a cold cache), $5 ≈ 60 to 110 sessions; first text median 1.7 s, p90 5.2 s (4.6 s median with tools). A full eval run costs about $0.90 to $1.00. Real API spend in C7: $3.12.<br>• **Open for C8:** "how much is this one?" on a product page still sometimes gets "which coffee?" (about 1 in 3 before the final run); the next fix is clearer wording in the context message (`lib/chat/context.ts`). Replies to injection attempts can sound stiff; some replies run to 7 to 9 sentences; decline replies still get chips. Eval spend counts toward the chat's monthly spend guard | Owner, C7 review |
| 2026-12-01 | **C6 sign-off:**<br>• Build choices (owner Q&A before C6): brewing answers live in `knowledge/quick-answers.md`, read by quick answers only; extras: shipping quote per named country, distance to free shipping from the cart, and "this one" on a product page (no adding to the cart: it points to the card's button); FAQ entries get first-person `quick:` lines where they talk about Mila; the intro is the brief's draft; non-English messages get "I can only answer in English right now"; unknown questions get the team chip, which opens the lead form; the form is prefilled with the lead type and the visitor's message; work happens on `main`.<br>• Additions while building: `cards:` and `offer-team` comment lines in the FAQ; a general health answer; the team chip sends the visitor's earlier message; dev simulations `unavailable` and `transient` run through the real route; `CHAT_UNAVAILABLE_TTL_SEC` (dev only) shortens the flag; log lines carry a `fallback` reason; the shared `lib/chat/shipping.ts` feeds both the tool and quick answers (the tool now says "the United Kingdom").<br>• Copy approved as proposed (`bot.fallback`, the `quick:` lines and `quick-answers.md`). `bot.messages.fallbackIntro` is gone; `bot.messages.budget` is only the widget's safety net now.<br>• Checks: golden tests (47 questions, two paraphrases each, off-topic prompts, recommendations); scenarios 1 to 7 and 9 in the browser with the key unset (8 not shown: C6 adds no layout); a real 45 s flag expired and AI mode returned without a restart. Real API spend in C6: $0.039 (one turn after a cache expiry; its first text took 9.7 s, a C7 item) | Owner, C6 review |
| 2026-11-29 | **C5 sign-off:**<br>• Build choices (owner Q&A before C5): the owner created the Upstash database, and the shared limits were tested for real with two `next start` processes; limit keys are the same in dev and prod (`bb:<BUSINESS_ID>:`), so production should get its own database; Claude generated `CHAT_SESSION_SECRET` and `EVAL_SECRET` into `.env.local`; production without Upstash logs an error and runs in memory; eval-key requests count spend but the spend guard never blocks them; the global day cap ends as budget (quick answers mode from C6), not 429 `rate`; the IP-day limit has its own copy `bot.messages.dailyLimit` ("You've sent a lot of messages today. Please try again {retryAfter}, or reach the team through the Contact page.") and a Contact button (notice kind `daily`); a turn that fails before any text gives back its session, IP-day and global counts.<br>• Approved additions: the burst `retryAfter` is Upstash's window end plus 1 s, so a countdown never ends in a second refusal (checked live); a thrown `checkBotId()` lets the request through to the limits with a warning; the checks take two parallel round trips to the store instead of six; log lines also carry `status` and `store`, and refused requests are logged too.<br>• Findings: Vercel's docs say no `withBotId` wrapper is needed (the package README is older). A local production build can't use the widget, because BotID's client waits for Vercel; test with `next dev`. Real API spend in C5: $0.052 | Owner, C5 review |
| 2026-11-29 | **C4 sign-off:**<br>• Build choices (owner Q&A before C4, all recommended options): Mila's cart adds and the chat's Add to cart skip the "Cart limit reached" toast (`addToCart(…, { toast: false })`); Undo takes away only the bags Mila added, never going below the earlier quantity, and works for the whole chat; the lead card shows Mila's summary as a read-only row; Edit can change the lead type too; an older unsent lead card is marked replaced once a newer one appears; Send doesn't start a new Mila turn; a card caught in "sending" by a reload comes back ready to send; follow-up chips are disabled (not hidden) while sending is blocked; older product cards keep working; dev simulations `cards`, `cart`, `lead` and `lead-form`; form mode is built for C6.<br>• Copy approved as proposed (`bot.ui.product`, `bot.ui.cart`, `bot.ui.lead`). A chip for a full line uses an alert icon, not a check.<br>• The streaming tab adds the bags before the part is stored (`lib/chat/cart.ts`, action `cart_applied`), so a stored `cart_add` part is always applied; the reducer stays pure.<br>• **Open for C7:** scenarios 11 and 12 fail in the model, not the widget. The cart and page reach the server (checked in the request), but Mila says she can't see the cart or which product page the visitor is on, also through `scripts/chat.mjs`. Also for C7: she mentioned "the website confirmed" (a website note) and volunteered that the store is a demo.<br>• For C8: the reply announcement reads raw Markdown. `npm test` must run from a `C:\` path on this machine (a lowercase `c:\` working directory loads Vitest twice) | Owner, C4 review |
| 2026-11-29 | **C3 sign-off:**<br>• Avatar option A (bean on leaf green). New copy approved: the budget message, "Chat with Mila, new message" and "Message Mila".<br>• Build choices (owner Q&A before C3, all recommended options): the client keeps its own sent count so Start over doesn't lift the cap; while one tab streams, other tabs show the reply and "Sending…"; the unread dot is set in C3; a dev-only simulate menu sits next to the footnote; the counter shows from 400 characters with a hard stop at 500; the panel/full-screen switch stays at 640 px.<br>• The dev reload loop from the first C3 attempt did not come back with `next/dynamic`, checked with one and two dev clients.<br>• A budget limit without `retryAfter` pauses sending for 10 minutes until C6 | Owner, C3 review |
| 2026-11-29 | **C2 sign-off:** when a visitor asks for something we don't offer, Mila says so and also offers to pass the request to the team (name and email), as PRD 9 scenario 4 expects. Prompt rule 2 | Owner, C2 review |
| 2026-11-29 | **C2 build choices (owner Q&A before C2):**<br>• C1 approved and committed before C2 started.<br>• C2 test runs: up to $1 without asking again; the key is treated as the $5-capped one.<br>• The owner reviews the prompt at the end, with the transcripts.<br>• Em dashes are also replaced in the stream (a comma, or removed at the start of a line); en dashes in ranges stay.<br>• Health: Mila says she isn't qualified in her own words, not a fixed sentence.<br>• No text links for coffees shown as cards; link a coffee only when it has no card.<br>• Shipping without a country: prices right away, then ask the country for a delivery time.<br>• `done` carries usage on every development request (never in production).<br>• If time to first text misses 2 s, report it and tune in C7.<br>• The burst limiter stays on in development; `scripts/chat.mjs` waits and retries once | Owner, C2 Q1 to Q12 |
| 2026-11-29 | **C2 findings (approved with C2):**<br>• The stream response sends `Cache-Control: no-store, no-transform`, because Next's gzip held all text deltas until the end of the turn.<br>• The context message starts with "Website context:" and reads as plain statements, and the prompt says it is how Mila sees the page and cart (she sometimes called a bare "Page: … Cart: …" list unverified).<br>• After a tool result, the API returns Mila's reply text in one burst (measured with and without fallbacks), so for tool turns the first text comes 3 to 6 s after sending; cards come earlier. Left for C7 | Claude, C2 |
| 2026-11-29 | **Technical choices from the Claude API reference:**<br>• The visitor context goes in a mid-conversation system message, which keeps the cache prefix.<br>• Mila calls her tools first, because between-tool text can come back as empty thinking blocks.<br>• Follow-ups come from a trailing tag, not a tool.<br>• History is text only, which the preserved-thinking check allows.<br>• `max_tokens` is 2048, because thinking counts toward it.<br>• `eager_input_streaming` stays off: tool inputs are tiny, and strict validation stays on | Claude, approved with the plan |
| 2026-11-29 | **Roadmap:** its own doc plus one brief per milestone, with an owner review after each. The website was committed and pushed first | Owner Q1 to Q3 |
| 2026-11-29 | **Content:** Claude drafts all store facts for review. The Daniel Hayes testimonial is rewritten and the 2021 subscription launch is dropped from the store facts. `/shipping` and `/privacy` are built in C1 | Owner Q4 to Q6 |
| 2026-11-29 | **Model:** Claude Sonnet 5.5 with the $5/month Console cap. When the AI is unavailable, scripted **quick answers mode** takes over | Owner Q7, Q8 |
| 2026-11-29 | **Abilities:** Mila adds to the cart when asked, reads the cart, quotes shipping per country, and knows which page the visitor is on | Owner Q9, Q10 |
| 2026-11-29 | **Language and scope:**<br>• Mila replies in the visitor's language. The UI stays in English.<br>• Brief small talk and coffee-adjacent topics are fine.<br>• Competitors get a polite decline.<br>• She always says she's an AI when asked | Owner Q11, Q12 |
| 2026-11-29 | **Protection:** Upstash Redis for limits and the spend guard (the only KV in the project), a signed session cookie and Vercel BotID | Owner Q13 |
| 2026-11-29 | **Quality and privacy:** Vitest unit tests plus an eval script against the real API. Server logs hold metadata only | Owner Q14, Q15 |
| 2026-11-29 | **Widget:**<br>• SVG avatar drawn by Claude.<br>• Follow-up chips, page-aware greeting and an unread badge.<br>• The chat lives in localStorage for 24 h.<br>• The launcher is hidden on `/checkout` and while the cart or a product modal is open | Owner Q16 to Q19 |
| 2026-11-29 | **Leads and deploy:** leads are not emailed, they only look sent (`sendLead` demo mode, no Web3Forms key). The Anthropic key is in `.env.local`. Deploy comes later | Owner Q20 |

---

## 9. Deploy checklist

Written in C8 (2026-12-01). The owner deploys when ready; follow it top to bottom.

**1. Vercel project and domain**
- [ ] Import the GitHub repo into a new Vercel project (framework: Next.js, default build command).
- [ ] Add the custom domain in Vercel and set the DNS records it shows. HTTPS is automatic.
- [ ] The site sends HSTS (two years, subdomains, no `preload`). Only add `preload` and submit the domain to hstspreload.org if every subdomain will always be HTTPS.

**2. Environment variables** (Vercel → Settings → Environment Variables; Production, and Preview if you want the chat there)

| Name | Value | Notes |
|---|---|---|
| `ANTHROPIC_API_KEY` | a **production** key | Create it in a Console workspace with the **$5/month** spend limit. Not the development key. Leave it unset on Preview to run Preview in quick answers mode |
| `CHAT_SESSION_SECRET` | a new random secret (32+ bytes) | Generate a fresh one, e.g. `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`. Don't reuse the dev one. Without it production runs in quick answers mode |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | from the Vercel Marketplace Upstash integration | Use a **separate** database from development: limit keys are the same in every environment (`bb:<BUSINESS_ID>:…`). Without Upstash, production runs on per-instance memory limits only and logs an error |
| `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY` | test keys (`sk_test_`, `pk_test_`) | Set them **before** the first build: `/checkout` is prerendered. The app refuses live keys |
| `NEXT_PUBLIC_SITE_URL` | `https://<your-domain>` | The Stripe return URL and product photos. Without it the request host is used |
| `BUSINESS_ID` | `brew-and-bean` | Optional (this is the default) |

Do **not** set `EVAL_SECRET` or `CHAT_UNAVAILABLE_TTL_SEC` in Vercel; production ignores them anyway. `NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY` stays unset (leads are in demo mode).

**3. BotID**
- [ ] Nothing to configure: BotID works on Vercel without a config wrapper (C5 finding). Deep Analysis is optional on paid plans.
- [ ] A local `next start` can't use the widget (BotID's client waits for Vercel), so test the chat with `next dev` locally or on a Vercel deployment.

**4. Deploy, then check on the live URL**
- [ ] `curl -I https://<your-domain>/` shows `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Content-Security-Policy: frame-ancestors 'self'` and `Permissions-Policy`, and no `X-Powered-By`.
- [ ] Run PRD scenarios 1 to 15 on desktop and on a real phone (iOS Safari: the composer stays above the keyboard; portrait and landscape). The [60-second demo](../README.md#60-second-demo) in the README is a quick subset.
- [ ] Vercel → Logs: find one `{"evt":"chat_turn",…}` line. It has `mode`, `status`, `store: "upstash"`, `costUsd`, hashed `ip` and `session`, and **no** message text. `store: "memory"` means the Upstash variables are missing.
- [ ] Checkout: a test payment with `4242 4242 4242 4242` completes and the success page shows the order.
- [ ] In the Anthropic Console, the production workspace shows the spend from your test messages.

**5. Keep in mind**
- The privacy page says the limiter data (hashed IP, session cookie) is kept for up to 2 days. Vercel's own log retention depends on the plan; if you add a log drain, check that it keeps logs no longer than that, or update `/privacy`.
- The spend guard (`chat.budget`: $0.50 a day, $4.50 a month) switches Mila to quick answers mode before the Console's $5 cap is reached.
- **Credit:** the Anthropic account's prepaid credit ran out during C8 (2026-12-01). Top it up before deploying, or Mila stays in quick answers mode (since C8 an exhausted balance gives quick answers, not errors). Credit is per account, so development and production keys share it.
