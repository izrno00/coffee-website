// Talks to Mila's chat endpoint from the terminal (Chat-roadmap C2).
//
//   node scripts/chat.mjs "message" [--path /shop/tamale] [--cart tamale:2,oruro:1] [--repl] [--raw] [--url http://localhost:3000]
//
// Needs the dev server (`npm run dev`). Prints every event, the time to the
// first event and the first text, and (in development) the turn's tokens and
// cost. --repl keeps the conversation going and adds the website notes the
// widget would add. REPL commands: /sent /edit /failed (the last lead card),
// /undo (the last cart add), /path <path>, /cart, /quit.
//
// Every run that reaches the model costs money: about $0.01 a message with a
// warm cache, about $0.04 for the first message after 5 idle minutes.
// C7's eval script reuses `postTurn()`.

import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";

const MAX_PER_LINE = 10;

// ---------------------------------------------------------------------------
// Request code (shared with C7)
// ---------------------------------------------------------------------------

/** Parses NDJSON lines from a fetch body, handling chunk boundaries and a last line without a newline. */
export async function* readEvents(body) {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const chunk of body) {
    buffer += decoder.decode(chunk, { stream: true });
    let newline;
    while ((newline = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (line) yield JSON.parse(line);
    }
  }
  buffer += decoder.decode();
  if (buffer.trim()) yield JSON.parse(buffer.trim());
}

/**
 * Sends one turn. Calls `onEvent(event, msSinceStart)` for every event and
 * returns the events, timings and, for a JSON failure (400/429), its body.
 */
export async function postTurn({ url, messages, context, headers = {}, onEvent = () => {}, signal }) {
  const startedAt = performance.now();
  const response = await fetch(`${url}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({ messages, context }),
    signal,
  });

  const timings = { status: response.status, firstEventMs: null, firstContentMs: null, firstTextMs: null, totalMs: null };
  if (!response.headers.get("content-type")?.includes("application/x-ndjson")) {
    const failure = await response.json().catch(() => ({ error: `HTTP ${response.status}` }));
    timings.totalMs = Math.round(performance.now() - startedAt);
    return { events: [], failure, timings };
  }

  const events = [];
  for await (const event of readEvents(response.body)) {
    const ms = Math.round(performance.now() - startedAt);
    timings.firstEventMs ??= ms;
    // First thing the visitor sees: text or cards (the mode event isn't visible).
    if (event.type !== "mode") timings.firstContentMs ??= ms;
    if (event.type === "text") timings.firstTextMs ??= ms;
    events.push(event);
    onEvent(event, ms);
  }
  timings.totalMs = Math.round(performance.now() - startedAt);
  return { events, failure: null, timings };
}

/** The assistant message the widget would store: its text plus the notes for the next request. */
export function assistantMessage(events) {
  const text = events.filter((event) => event.type === "text").map((event) => event.delta).join("");
  const notes = {};
  const products = events.filter((event) => event.type === "products").flatMap((event) => event.items.map((item) => item.slug));
  if (products.length > 0) notes.products = [...new Set(products)];
  const added = events.filter((event) => event.type === "cart_add").flatMap((event) => event.items);
  if (added.length > 0) notes.cartAdded = added.map(({ slug, quantity }) => ({ slug, quantity }));
  if (events.some((event) => event.type === "lead_draft")) notes.lead = "shown";
  return { role: "assistant", text, ...(Object.keys(notes).length > 0 ? { notes } : {}) };
}

// ---------------------------------------------------------------------------
// Terminal output
// ---------------------------------------------------------------------------

const tty = process.stdout.isTTY;
const paint = (code) => (text) => (tty ? `\x1b[${code}m${text}\x1b[0m` : text);
const dim = paint("2");
const cyan = paint("36");
const yellow = paint("33");
const red = paint("31");
const green = paint("32");

const money = (amount) => `$${amount.toFixed(2)}`;

function printEvent(event, raw, ms) {
  if (raw) {
    process.stdout.write(`${dim(`${String(ms).padStart(6)}ms`)} ${JSON.stringify(event)}\n`);
    return;
  }
  switch (event.type) {
    case "mode":
      process.stdout.write(dim(`[mode: ${event.value}]\n`));
      break;
    case "text":
      process.stdout.write(event.delta);
      break;
    case "products":
      process.stdout.write(
        `\n${cyan("[cards]")} ${event.items.map((item) => `${item.name} (${item.slug}) · ${item.origin} · ${item.roast} · ${money(item.price)}`).join(cyan(" | "))}\n`,
      );
      break;
    case "cart_add":
      process.stdout.write(
        `\n${green("[cart]")} ${event.items.map((item) => `+${item.quantity} ${item.name}${item.capped ? " (capped)" : ""}`).join(", ")}\n`,
      );
      break;
    case "lead_draft": {
      const { lead } = event;
      process.stdout.write(
        `\n${yellow("[lead card]")} ${lead.typeLabel} · ${lead.name} · ${lead.email}${lead.company ? ` · ${lead.company}` : ""}\n` +
          `  message: ${lead.message}\n  summary: ${lead.summary}\n`,
      );
      break;
    }
    case "suggestions":
      process.stdout.write(`\n${cyan("[chips]")} ${event.items.join(cyan(" | "))}\n`);
      break;
    case "limit":
      process.stdout.write(`\n${red(`[limit: ${event.reason}]`)} ${event.message}${event.retryAfter ? ` (retry in ${event.retryAfter}s)` : ""}\n`);
      break;
    case "error":
      process.stdout.write(`\n${red("[error]")} ${event.message} ${dim(event.retryable ? "(retryable)" : "(not retryable)")}\n`);
      break;
    case "done": {
      const usage = event.usage;
      process.stdout.write(
        `\n${dim(
          usage
            ? `[done] ${usage.calls} call(s) · input ${usage.inputTokens} · output ${usage.outputTokens} · cache read ${usage.cacheReadTokens} · cache write ${usage.cacheWriteTokens} · ~$${usage.costUsd.toFixed(4)}`
            : "[done]",
        )}\n`,
      );
      break;
    }
    default:
      process.stdout.write(`\n${dim(JSON.stringify(event))}\n`);
  }
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const options = { message: null, path: "/", cart: [], repl: false, raw: false, url: "http://localhost:3000" };
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === "--repl") options.repl = true;
    else if (arg === "--raw") options.raw = true;
    else if (arg === "--path") options.path = argv[++index];
    else if (arg === "--url") options.url = argv[++index].replace(/\/$/, "");
    else if (arg === "--cart") {
      options.cart = argv[++index]
        .split(",")
        .filter(Boolean)
        .map((pair) => {
          const [slug, quantity = "1"] = pair.split(":");
          return { slug: slug.trim(), quantity: Number(quantity) };
        });
    } else if (!arg.startsWith("--") && options.message === null) options.message = arg;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return options;
}

/** Adds bags to the simulated cart the way the widget would (one line per slug, capped). */
function applyCartAdd(cart, items) {
  for (const { slug, quantity } of items) {
    const line = cart.find((item) => item.slug === slug);
    if (line) line.quantity = Math.min(MAX_PER_LINE, line.quantity + quantity);
    else cart.unshift({ slug, quantity: Math.min(MAX_PER_LINE, quantity) });
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function sendAndPrint(options, messages, cart) {
  for (let attempt = 0; ; attempt++) {
    const { events, failure, timings } = await postTurn({
      url: options.url,
      messages,
      context: { path: options.path, cart },
      onEvent: (event, ms) => printEvent(event, options.raw, ms),
    });

    if (failure) {
      // Pace instead of failing when the burst limit kicks in (owner, 2026-11-29).
      if (timings.status === 429 && failure.reason === "rate" && failure.retryAfter && attempt === 0) {
        process.stdout.write(dim(`[429 rate] waiting ${failure.retryAfter}s and retrying once\n`));
        await sleep(failure.retryAfter * 1000);
        continue;
      }
      process.stdout.write(`${red(`[HTTP ${timings.status}]`)} ${JSON.stringify(failure)}\n`);
      return null;
    }

    process.stdout.write(
      dim(`[time] first event ${timings.firstEventMs}ms · first visible ${timings.firstContentMs}ms · first text ${timings.firstTextMs ?? "none"}${timings.firstTextMs === null ? "" : "ms"} · total ${timings.totalMs}ms\n`),
    );
    for (const event of events) if (event.type === "cart_add") applyCartAdd(cart, event.items);
    return assistantMessage(events);
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const cart = options.cart.map((line) => ({ ...line }));
  const messages = [];

  // Git Bash on Windows rewrites "/shop/x" into "C:/Program Files/Git/shop/x";
  // run with MSYS_NO_PATHCONV=1 there. Printing the context makes that visible.
  const ask = async (text) => {
    messages.push({ role: "user", text });
    process.stdout.write(dim(`[context] path ${options.path} · cart ${cart.length ? cart.map((line) => `${line.slug}:${line.quantity}`).join(",") : "empty"}\n`));
    process.stdout.write(`${dim(`> ${text}`)}\n`);
    const reply = await sendAndPrint(options, messages, cart);
    if (reply) messages.push(reply);
    else messages.pop();
  };

  if (options.message) await ask(options.message);
  if (!options.repl) {
    if (!options.message) console.log('Usage: node scripts/chat.mjs "message" [--path /shop/tamale] [--cart tamale:2] [--repl] [--raw]');
    return;
  }

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const lastAssistant = () => messages.findLast((message) => message.role === "assistant");

  while (true) {
    const line = (await rl.question("\nyou> ")).trim();
    if (!line) continue;
    if (line === "/quit" || line === "/exit") break;
    if (["/sent", "/edit", "/failed"].includes(line)) {
      const message = lastAssistant();
      if (message?.notes?.lead) message.notes.lead = { "/sent": "sent", "/edit": "edited", "/failed": "failed" }[line];
      console.log(dim(message?.notes?.lead ? `[lead: ${message.notes.lead}]` : "[no lead card yet]"));
      continue;
    }
    if (line === "/undo") {
      const message = lastAssistant();
      for (const { slug, quantity } of message?.notes?.cartAdded ?? []) {
        const item = cart.find((entry) => entry.slug === slug);
        if (item) item.quantity -= quantity;
      }
      cart.splice(0, cart.length, ...cart.filter((item) => item.quantity > 0));
      if (message?.notes?.cartAdded) message.notes.cartUndone = true;
      console.log(dim(`[cart] ${JSON.stringify(cart)}`));
      continue;
    }
    if (line.startsWith("/path ")) {
      options.path = line.slice(6).trim();
      console.log(dim(`[path] ${options.path}`));
      continue;
    }
    if (line === "/cart") {
      console.log(dim(`[cart] ${JSON.stringify(cart)}`));
      continue;
    }
    await ask(line);
  }
  rl.close();
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(red(error.cause?.code === "ECONNREFUSED" ? "Can't reach the dev server. Is `npm run dev` running?" : String(error)));
    process.exitCode = 1;
  });
}
