# C8: Hardening and handoff

> Roadmap: [../Chat-roadmap.md](../Chat-roadmap.md) · Needs: C7 · Next: deploy (owner, later)

## Goal

Bring Mila to production quality: accessible, responsive, fast, and graceful under every failure. Leave the project ready for the owner to deploy, with docs that explain how Mila works and how to point her at another business.

## Read first

- Everything in the roadmap, PRD 9 and 10, Tech 10 to 15, UI-rules A3, A7, A8 and A10.
- The `design:accessibility-review` skill for the audit.
- Next docs: `02-guides/content-security-policy.md` (if headers are added), `02-guides/lazy-loading.md`.

## Scope and files

### 1. Accessibility audit (WCAG 2.1 AA)
- **Keyboard path:** launcher → window → composer → chips → cards → lead card → close. Focus is visible and returns correctly, including after the product modal and the cart panel.
- **Screen reader:** the dialog label, the live region announcing completed replies (not tokens), and labels for icon buttons, chips and the unread dot.
- **Contrast:** check visitor bubbles on `bot-accent`, chips, notices and the lead card, and record the ratios in UI-rules B1 or B6.
- **Sizes:** 44 px targets everywhere; 200% zoom; reduced motion (typing indicator and transitions).

### 2. Responsive QA
- Widths 320, 375, 768, 1024 and 1440.
- Phone checks: iOS Safari keyboard (the composer stays visible), safe areas, landscape, and the launcher clear of the Toast and page UI.
- No horizontal scroll.

### 3. Performance
- First load ships only the launcher. Confirm the `ChatWindow` chunk is lazy and record the sizes.
- No layout shift from the launcher or greeting.
- Run Lighthouse on Home and Shop before and after the widget: no meaningful regression.

### 4. Failure drills
Each one must end in a clear state, with a working composer or a stated reason:

| Drill | Expected |
|---|---|
| Network drops mid-reply | partial text kept, Retry |
| Server 500 / malformed stream | error + Retry |
| No events for 30 s | timeout error + Retry |
| Invalid API key | quick answers mode |
| Spend guard tripped | quick answers mode |
| Upstash unreachable | in-memory fallback + warning log, chat keeps working |
| BotID 403 | verify message |
| localStorage blocked or corrupted | chat works, fresh start |
| Two tabs chatting at once | no duplicated cart adds, no lost messages |

### 5. Security pass
- `ANTHROPIC_API_KEY`, `CHAT_SESSION_SECRET` and the Upstash token are absent from the client bundle (grep `.next/static` after `npm run build`).
- `server-only` is on every `lib/chat` server module and on `lib/business`.
- Every request field is validated by zod. The eval and simulate headers are ignored in production (test with `next start`).
- If security headers are added, `connect-src` must allow the Stripe and BotID endpoints (Tech 12).

### 6. Docs and handoff
- **PRD, Tech and UI-rules** match what was built. Mark the decisions that changed during C1 to C7.
- **`/privacy`** is re-checked line by line against the real behavior (storage time, logs, cookies, providers).
- **README:**
  - "How Mila works": the architecture diagram, where the prompt and tools live, how to run `scripts/chat.mjs` and the evals;
  - "Swap the business": what to put in `business/<id>/` and set `BUSINESS_ID`.
- **Deploy checklist** in `docs/Chat-roadmap.md`:
  - Vercel project and domain;
  - env vars: `ANTHROPIC_API_KEY` (a production key in a workspace with the **$5/month** cap), `CHAT_SESSION_SECRET`, Upstash (Vercel Marketplace integration), `STRIPE_*`, `NEXT_PUBLIC_SITE_URL`, `BUSINESS_ID`;
  - BotID works without a config wrapper on Vercel; Deep Analysis is optional on paid plans;
  - from C5: a local `next start` can't use the widget (BotID waits for Vercel), so test with `next dev` or on Vercel. Use a separate Upstash database for production, because keys are the same in every environment. Production without Upstash runs on per-instance memory limits only;
  - after deploy: run the scenarios on the live URL and check one log line.
- **Demo script** for the 60-second demo: which questions to ask, in which order, to show recommendation, cart help, lead capture and a refusal.

## Reuse

- Everything from C1 to C7; the eval runner for a final full run.

## Out of scope

- Deploying (owner, later).
- New features. Anything new goes to the owner as a suggestion.

## Done when

- [ ] PRD scenarios 1 to 15 pass on desktop and on a real phone (owner run), and the latest full eval run meets the C7 targets.
- [ ] The accessibility audit has no open AA issues, and the contrast ratios are recorded.
- [ ] Every failure drill gives the expected state.
- [ ] The security pass is clean.
- [ ] The docs, README, deploy checklist and demo script are written.
- [ ] `npm run lint`, `npm run build` and `npm test` pass.

## Owner review

Share:
- the audit and drill results;
- the bundle and Lighthouse numbers;
- the README and deploy checklist;
- the demo script.

Then the owner decides when to deploy.
