# C5: Protection, limits and logging

> Roadmap: [../Chat-roadmap.md](../Chat-roadmap.md) · Needs: C4 · Next: C6

## Goal

Make `/api/chat` safe to share as a public link:
- limits shared across serverless instances;
- a 20-message cap that "Start over" can't reset;
- a spend guard that acts **before** the $5 Console cap does;
- bot protection;
- logs that tell us cost and health without storing what visitors wrote.

## Read first

- PRD 4.6, Tech 8 (limits and cost) and 12 (security).
- Next docs:
  - `03-api-reference/03-file-conventions/instrumentation-client.md`
  - `03-api-reference/04-functions/cookies.md` (cookies can't be set after streaming starts)
  - `03-api-reference/04-functions/after.md`
  - `02-guides/environment-variables.md`
- Vendor docs:
  - Vercel BotID: <https://vercel.com/docs/botid/get-started> and its local development page.
  - Upstash Ratelimit: <https://upstash.com/docs/redis/sdks/ratelimit-ts/gettingstarted>.

## Scope and files

### 1. Dependencies
`npm i @upstash/redis @upstash/ratelimit botid`.

### 2. `lib/chat/limits/` (replaces the C2 in-memory bucket)
- **One interface, two adapters:**
  ```ts
  interface LimitStore {
    window(key: string, limit: number, windowSec: number): Promise<{ ok: boolean; retryAfterSec: number }>;
    increment(key: string, ttlSec: number): Promise<number>;
    addFloat(key: string, amount: number, ttlSec: number): Promise<number>;
    getFloat(key: string): Promise<number>;
  }
  ```
- **Upstash adapter:**
  - Used when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set; `Redis.fromEnv()`.
  - `Ratelimit.slidingWindow` for the windows. Turn `analytics` off, so there is no pending promise to await.
  - `INCR`/`EXPIRE` for counters and `INCRBYFLOAT`/`EXPIRE` for spend.
- **In-memory adapter:** used otherwise. Best effort, pruned so memory stays bounded.
- **Failures:** if Upstash errors, fail open to the in-memory adapter for that request and log a warning. The Console cap is the backstop.
- **Keys:** prefixed `bb:<BUSINESS_ID>:`. TTLs:
  - IP day and session: 24 h;
  - global day and spend day: 48 h;
  - spend month: 35 days.
- **Checks, in order, all before the model is called.** The values come from `config.chat.limits`; rate checks return 429 `{ reason, retryAfter }`, budget checks hand over to C6.
  1. BotID
  2. Session cookie
  3. zod validation
  4. IP burst (8/min)
  5. IP per day (40)
  6. **Session cap** (20 user messages per session, counted on the server)
  7. Global per day (150)
  8. Spend guard
- **Counting:** a user message counts toward the session and IP-day limits when the server accepts the turn. A turn that ends in `error` before any text was streamed gives the session count back, so Retry is fair.

### 3. `lib/chat/session.ts`
- **Cookie:** `bb_chat_sid` = `<uuid>.<hmac>`, HMAC-SHA256 with `CHAT_SESSION_SECRET` (`node:crypto`, constant-time compare).
  - httpOnly, `SameSite=Lax`, `Secure` in production, `Path=/api/chat`, max-age 24 h (it matches the 24 h chat expiry).
  - Missing or tampered: issue a new one.
- Set the cookie with a `Set-Cookie` header on the `Response` itself, **before** streaming starts.
- **Missing secret:**
  - In development, use an ephemeral per-process secret and log one warning.
  - In production, log an error and treat the request as unavailable (`limit/budget` now; C6 makes it quick answers mode). The deploy checklist in C8 lists the variable.
- "Start over" in the widget doesn't touch the cookie, so it can't reset the cap.

### 4. `lib/chat/budget.ts` (spend guard)
- After every model call: `cost = (input × inputPerMTok + output × outputPerMTok + cacheWrite × cacheWritePerMTok + cacheRead × cacheReadPerMTok) / 1e6`, with prices from `config.chat.pricing`.
- Add the cost to the daily and monthly keys.
- Before calling the model: if either total ≥ `config.chat.budget.dailyUsd` or `monthlyUsd`, don't call it. Emit `limit/budget` for now; C6 turns this into quick answers mode.
- Days and months are UTC.

### 5. BotID
- **`instrumentation-client.ts`** (project root):
  ```ts
  import { initBotId } from "botid/client/core";
  initBotId({ protect: [{ path: "/api/chat", method: "POST" }] });
  ```
- **Route:** `const { isBot } = await checkBotId()` (from `botid/server`) is the first thing it does. A bot gets `403 { reason: "verify" }`, and the widget shows `bot.messages.verifyFailed`.
- **Local development** always passes. On Vercel no config wrapper is needed (see their docs). Note in the report that real verification can only be checked after deploy.

### 6. IP handling
- Take the first entry of `x-forwarded-for`, or `x-real-ip`; fall back to "unknown".
- Hash it with `HMAC(CHAT_SESSION_SECRET, ip)`, truncated to 16 hex characters, before using it in any key or log. Never log or store the raw IP.

### 7. `lib/chat/log.ts`
- One JSON line per turn via `console.info`, written inside `after()` so it never delays the response.
- **Fields:**
  - `evt: "chat_turn"`, `mode`, `iterations`, `tools` (names only), `stopReason`;
  - `ttftMs`, `totalMs`;
  - `usage` (the four token counts), `costUsd`;
  - `limit` or `errorClass`;
  - `session` (hashed), `ip` (hashed).
- **Never** message text, names, emails or cart contents.

### 8. Eval bypass (development only)
An `x-eval-key` header equal to `EVAL_SECRET` skips steps 4 to 7 of the check order, and makes `done` include `usage` (C7 needs it for cost). It is ignored when `NODE_ENV === "production"`. The spend guard still counts.

### 9. Widget wiring
Check that C3's states get what they need:
- 429 `rate` comes with `retryAfter` (countdown);
- 429 `session` shows the session-cap notice with the Contact link;
- 403 shows the verify message.

Add `CHAT_SESSION_SECRET`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` and `EVAL_SECRET` (names only) to `.env.example`.

## Reuse

- C2's route, `limits.ts` checks and `errors.ts`; the `getConfig().chat` values from C1.
- `after()` from `next/server` for logging.

## Out of scope

- Quick answers content and switching (C6). Until then, budget and unavailable states end in `limit/budget`.
- Evals (C7).
- Deploying and enabling BotID Deep Analysis (later, owner).

## Done when

- [ ] Rapid-fire messages hit the burst limit. The widget shows the friendly countdown, not an error.
- [ ] The 20-message cap holds across reload, "Start over" and a new tab. Clearing cookies gives a fresh session but still meets the IP-day limit.
- [ ] Lowering `budget.dailyUsd` to a tiny value trips the spend guard, and no model call is made after that.
- [ ] A tampered cookie is replaced; a missing secret behaves as described for dev and production.
- [ ] Log lines contain no message text and no raw IP. Show a sample.
- [ ] With Upstash configured (if the owner created a database): two server processes share the limits. Without it: the in-memory adapter works and the logs say which adapter is active.
- [ ] Unit tests:
  - in-memory adapter (windows, counters, floats, TTL pruning);
  - cookie sign, verify and tamper;
  - cost math;
  - IP parsing and hashing;
  - check order (first failure wins).
- [ ] `npm run lint`, `npm run build` and `npm test` pass.

## Owner review

Share:
- the limit values in use;
- what each limit looks like in the widget (screenshots);
- a sample log line;
- whether the Upstash path was tested for real or is waiting for deploy.
