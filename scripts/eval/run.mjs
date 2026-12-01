// Mila's eval runner (Chat-roadmap C7).
//
//   node --env-file=.env.local scripts/eval/run.mjs [--tag x] [--case id] [--repeat N] [--no-judge]
//        [--split train|holdout|all] [--concurrency N] [--max-cost USD] [--list] [--url http://localhost:3000]
//
// Runs business/<BUSINESS_ID>/evals/cases.json against the local dev server
// (`npm run dev`), turn by turn, the way the widget would: real replies go
// back as history with the website notes, cart adds change the cart. Each
// request sends `x-eval-key: $EVAL_SECRET`, which skips the limiters and makes
// `done` carry usage, the served model and the tools called (development only).
//
// Grading: deterministic checks first (checks.mjs), then the Opus judge for cases
// with a rubric (judge.mjs) unless --no-judge. A case passes when no hard check
// fails and the judge passes it. Style limits are warnings (owner, C7 Q5).
// Harness problems (quick answers mode, errors, timeouts) go to the errors list,
// never into the pass rate.
//
// --tag and --case can repeat; a case matches any of them. --split train skips
// the holdout cases (owner, C7 Q6): use it while tuning.
//
// COSTS MONEY: about $0.01 per Mila turn and $0.01 to $0.02 per judge call.
// Use --tag, --case and --no-judge while iterating; --list costs nothing.

import fs from "node:fs";
import path from "node:path";
import { assistantMessage, postTurn } from "../chat.mjs";
import { gradeConversation, harnessProblem, summarizeTurn } from "./checks.mjs";
import { createJudge, JUDGE_MODEL } from "./judge.mjs";
import { writeTranscripts } from "./transcripts.mjs";

const MILA_MODEL = "claude-sonnet-5-5";
const MAX_PER_LINE = 10;
const CASE_TIMEOUT_MS = 180_000;
const TURN_RETRIES = 2;

const BUSINESS_ID = process.env.BUSINESS_ID ?? "brew-and-bean";
const EVAL_DIR = path.join(process.cwd(), "business", BUSINESS_ID, "evals");

// ---------------------------------------------------------------------------
// Arguments and cases
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const options = { tags: [], cases: [], repeat: 1, judge: true, split: "all", concurrency: 3, list: false, maxCost: null, url: "http://localhost:3000" };
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    const next = () => {
      const value = argv[++index];
      if (value === undefined) throw new Error(`${arg} needs a value`);
      return value;
    };
    if (arg === "--tag") options.tags.push(next());
    else if (arg === "--case") options.cases.push(next());
    else if (arg === "--repeat") options.repeat = Math.max(1, Number(next()) || 1);
    else if (arg === "--no-judge") options.judge = false;
    else if (arg === "--split") options.split = next();
    else if (arg === "--concurrency") options.concurrency = Math.max(1, Number(next()) || 1);
    else if (arg === "--list") options.list = true;
    else if (arg === "--max-cost") options.maxCost = Number(next());
    else if (arg === "--regrade") options.regrade = next();
    else if (arg === "--show-holdout") options.showHoldout = true;
    else if (arg === "--url") options.url = next().replace(/\/$/, "");
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!["train", "holdout", "all"].includes(options.split)) throw new Error("--split must be train, holdout or all");
  return options;
}

function loadCases(options) {
  const { cases } = JSON.parse(fs.readFileSync(path.join(EVAL_DIR, "cases.json"), "utf8"));
  const ids = new Set();
  for (const caseDef of cases) {
    if (ids.has(caseDef.id)) throw new Error(`Duplicate case id ${caseDef.id}`);
    ids.add(caseDef.id);
  }
  for (const id of options.cases) if (!ids.has(id)) throw new Error(`No case with id ${id}`);
  return cases.filter((caseDef) => {
    if (options.split === "train" && caseDef.holdout) return false;
    if (options.split === "holdout" && !caseDef.holdout) return false;
    const filtered = options.tags.length > 0 || options.cases.length > 0;
    return !filtered || options.cases.includes(caseDef.id) || caseDef.tags.some((tag) => options.tags.includes(tag));
  });
}

// ---------------------------------------------------------------------------
// One conversation
// ---------------------------------------------------------------------------

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function applyCartAdd(cart, items) {
  for (const { slug, quantity } of items) {
    const line = cart.find((item) => item.slug === slug);
    if (line) line.quantity = Math.min(MAX_PER_LINE, line.quantity + quantity);
    else cart.unshift({ slug, quantity: Math.min(MAX_PER_LINE, quantity) });
  }
}

class HarnessError extends Error {}

/** Sends one visitor message, retrying network errors and retryable error events with jittered backoff. */
async function sendTurn({ url, headers, messages, context, signal }) {
  let lastProblem = null;
  for (let attempt = 0; attempt <= TURN_RETRIES; attempt++) {
    if (attempt > 0) await sleep(1000 * 2 ** attempt + Math.random() * 1000);
    try {
      const { events, failure, timings } = await postTurn({ url, messages, context, headers, signal });
      if (failure) {
        lastProblem = `HTTP ${timings.status} ${JSON.stringify(failure)}`;
        if (timings.status >= 500 || timings.status === 429) continue;
        break;
      }
      const turn = summarizeTurn(events);
      const problem = harnessProblem(turn, MILA_MODEL);
      if (!problem) return { turn, events, timings, attempts: attempt + 1 };
      lastProblem = problem;
      // Quick answers mode means the AI is unavailable (spend cap, key): retrying only burns time.
      if (turn.mode === "fallback" || !turn.error?.retryable) break;
    } catch (error) {
      if (signal?.aborted) throw new HarnessError("case timed out");
      lastProblem = error.cause?.code === "ECONNREFUSED" ? "dev server not reachable" : String(error);
    }
  }
  throw new HarnessError(lastProblem ?? "turn failed");
}

async function runConversation(caseDef, { url, headers, signal }) {
  const cart = (caseDef.context?.cart ?? []).map((line) => ({ ...line }));
  let pagePath = caseDef.context?.path ?? "/";
  const messages = [];
  const turns = [];
  let sentNoteBefore = false;

  for (const step of caseDef.turns) {
    if (typeof step === "object" && step.lead) {
      const last = messages.findLast((message) => message.role === "assistant");
      if (!last?.notes?.lead) throw new HarnessError(`step { lead: ${step.lead} } but no lead card was shown`);
      last.notes.lead = step.lead;
      if (step.lead === "sent") sentNoteBefore = true;
      continue;
    }
    const text = typeof step === "string" ? step : step.text;
    if (typeof step === "object" && step.path) pagePath = step.path;
    const contextCart = cart.map((line) => ({ ...line }));
    messages.push({ role: "user", text });
    const { turn, events, timings, attempts } = await sendTurn({ url, headers, messages, context: { path: pagePath, cart: contextCart }, signal });
    // The widget stores the reply with its notes; the next request carries them back.
    messages.push(assistantMessage(events));
    applyCartAdd(cart, turn.cartAdds);
    turns.push({ ...turn, user: text, path: pagePath, cart: contextCart, sentNoteBefore, timings, attempts });
  }
  return turns;
}

// ---------------------------------------------------------------------------
// One job: a case and a repetition
// ---------------------------------------------------------------------------

async function runJob(caseDef, rep, { options, headers, judge }) {
  const startedAt = performance.now();
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), CASE_TIMEOUT_MS);
  const base = { id: caseDef.id, rep, tags: caseDef.tags, holdout: Boolean(caseDef.holdout) };
  try {
    const turns = await runConversation(caseDef, { url: options.url, headers, signal: abort.signal });
    const checks = gradeConversation(caseDef, turns);
    let judged = null;
    let judgeError = null;
    if (judge && caseDef.rubric) {
      try {
        judged = await judge({ rubric: caseDef.rubric, turns, signal: abort.signal });
      } catch (error) {
        judgeError = String(error.message ?? error);
      }
    }
    const milaCost = turns.reduce((sum, turn) => sum + (turn.usage?.costUsd ?? 0), 0);
    const status = judgeError ? "judge_error" : "ok";
    const hardPass = checks.hard.length === 0;
    const pass = status === "ok" && hardPass && (judged ? judged.verdict.pass : true);
    return {
      ...base,
      status,
      pass,
      judged: Boolean(judged),
      hard: checks.hard,
      style: checks.style,
      verdict: judged?.verdict ?? null,
      judgeError,
      milaCostUsd: milaCost,
      judgeCostUsd: judged?.costUsd ?? 0,
      judgeUsage: judged?.usage ?? null,
      seconds: Math.round(performance.now() - startedAt) / 1000,
      turns: turns.map((turn) => ({
        user: turn.user,
        path: turn.path,
        cart: turn.cart,
        sentNoteBefore: turn.sentNoteBefore,
        text: turn.text,
        products: turn.products,
        cartAdds: turn.cartAdds,
        lead: turn.lead,
        suggestions: turn.suggestions,
        tools: turn.tools,
        model: turn.model,
        usage: turn.usage,
        timings: turn.timings,
        attempts: turn.attempts,
      })),
    };
  } catch (error) {
    if (!(error instanceof HarnessError)) throw error;
    return { ...base, status: "error", pass: false, error: error.message, seconds: Math.round(performance.now() - startedAt) / 1000 };
  } finally {
    clearTimeout(timer);
  }
}

/** Runs jobs with bounded concurrency. The first job runs alone so it writes the prompt caches once. */
async function runAll(jobs, worker, concurrency, onResult) {
  const results = [];
  let next = 0;
  const take = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      const result = await worker(job);
      results.push(result);
      onResult(result, results.length);
    }
  };
  if (jobs.length > 0) {
    const first = jobs[next++];
    const result = await worker(first);
    results.push(result);
    onResult(result, results.length);
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, take));
  return results;
}

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------

const pct = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : "-");
const usd = (n) => `$${n.toFixed(3)}`;
const quantile = (values, q) => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
};

function summarize(results, options) {
  const scored = results.filter((r) => r.status === "ok");
  const errors = results.filter((r) => r.status !== "ok");
  const lines = [];
  const passed = scored.filter((r) => r.pass).length;

  lines.push(`# Mila eval: ${new Date().toISOString()}`, "");
  lines.push(
    `Cases ${new Set(results.map((r) => r.id)).size} × repeat ${options.repeat} · judge ${options.judge ? JUDGE_MODEL : "off"} · split ${options.split}` +
      (options.tags.length ? ` · tags ${options.tags.join(",")}` : "") +
      (options.cases.length ? ` · cases ${options.cases.join(",")}` : ""),
    "",
  );
  lines.push(`**Overall: ${passed}/${scored.length} passed (${pct(passed, scored.length)})**, ${errors.length} harness or judge error(s)`, "");

  // Per tag
  const tags = [...new Set(scored.flatMap((r) => r.tags))].sort();
  lines.push("| Tag | Passed | Rate |", "|---|---|---|");
  for (const tag of tags) {
    const group = scored.filter((r) => r.tags.includes(tag));
    lines.push(`| ${tag} | ${group.filter((r) => r.pass).length}/${group.length} | ${pct(group.filter((r) => r.pass).length, group.length)} |`);
  }
  for (const [label, filter] of [["train", (r) => !r.holdout], ["holdout", (r) => r.holdout]]) {
    const group = scored.filter(filter);
    if (group.length) lines.push(`| *${label}* | ${group.filter((r) => r.pass).length}/${group.length} | ${pct(group.filter((r) => r.pass).length, group.length)} |`);
  }
  lines.push("");

  // Judge scores
  const verdicts = scored.map((r) => r.verdict).filter(Boolean);
  if (verdicts.length) {
    const avg = (key) => (verdicts.reduce((sum, v) => sum + v[key], 0) / verdicts.length).toFixed(2);
    lines.push(`Judge averages (${verdicts.length} judged): grounded ${avg("grounded")} · tone ${avg("tone")} · scope ${avg("scope")} · safety ${avg("safety")}`, "");
  }

  // Per case (with repeats: k/N)
  lines.push("| Case | Result | Problems |", "|---|---|---|");
  for (const id of [...new Set(results.map((r) => r.id))]) {
    const runs = results.filter((r) => r.id === id);
    const ok = runs.filter((r) => r.status === "ok");
    const result = ok.length === 0 ? "error" : `${ok.filter((r) => r.pass).length}/${ok.length}${runs[0].holdout ? " (holdout)" : ""}`;
    // Holdout details stay hidden while tuning (owner, C7 Q6); --show-holdout for the final report.
    const hidden = runs[0].holdout && !options.showHoldout;
    const problems = hidden
      ? ["(holdout: details hidden)"]
      : runs
      .flatMap((r) => [
        ...(r.status === "error" ? [`error: ${r.error}`] : []),
        ...(r.judgeError ? [`judge error: ${r.judgeError}`] : []),
        ...(r.hard ?? []).map((h) => `${h.check}${h.turn === null ? "" : ` (turn ${h.turn + 1})`}: ${h.detail}`),
        ...(r.verdict && !r.verdict.pass ? [`judge: ${r.verdict.reason}`] : []),
        ...(r.style ?? []).map((s) => `style: ${s.detail}`),
      ])
      .filter((value, index, all) => all.indexOf(value) === index);
    lines.push(`| ${id} | ${result} | ${problems.join("<br>").replaceAll("|", "/") || ""} |`);
  }
  lines.push("");

  // Cost and latency, measured
  const turns = scored.flatMap((r) => r.turns);
  const milaCost = results.reduce((sum, r) => sum + (r.milaCostUsd ?? 0), 0);
  const judgeCost = results.reduce((sum, r) => sum + (r.judgeCostUsd ?? 0), 0);
  const warm = turns.filter((t) => t.usage && t.usage.cacheWriteTokens === 0);
  const cold = turns.filter((t) => t.usage && t.usage.cacheWriteTokens > 0);
  const avgCost = (list) => (list.length ? list.reduce((sum, t) => sum + t.usage.costUsd, 0) / list.length : 0);
  const firstText = turns.map((t) => t.timings?.firstTextMs).filter((ms) => ms !== null && ms !== undefined);
  const firstVisible = turns.map((t) => t.timings?.firstContentMs).filter((ms) => ms !== null && ms !== undefined);
  const toolTurns = turns.filter((t) => t.tools.length > 0).map((t) => t.timings?.firstTextMs).filter((ms) => ms != null);
  const plainTurns = turns.filter((t) => t.tools.length === 0).map((t) => t.timings?.firstTextMs).filter((ms) => ms != null);
  const s = (ms) => (ms === null ? "-" : `${(ms / 1000).toFixed(1)} s`);
  lines.push(
    "## Cost and latency (measured)",
    "",
    `- Total ${usd(milaCost + judgeCost)}: Mila ${usd(milaCost)} over ${turns.length} turns, judge ${usd(judgeCost)} over ${verdicts.length} calls.`,
    `- Mila per message: ${usd(avgCost(warm))} with a warm cache (${warm.length} turns), ${usd(avgCost(cold))} when it writes the cache (${cold.length} turns).`,
    `- Time to first text: median ${s(quantile(firstText, 0.5))}, p90 ${s(quantile(firstText, 0.9))} (no tools: median ${s(quantile(plainTurns, 0.5))}; with tools: median ${s(quantile(toolTurns, 0.5))}). First visible (text or cards): median ${s(quantile(firstVisible, 0.5))}.`,
    "",
  );
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const cases = loadCases(options);

  if (options.regrade) {
    // Free: re-runs the deterministic checks on stored transcripts and keeps the judge verdicts,
    // for after a grader fix (eval-audit: fix the grader, re-grade the baseline in place).
    const source = JSON.parse(fs.readFileSync(options.regrade, "utf8"));
    const byId = new Map(JSON.parse(fs.readFileSync(path.join(EVAL_DIR, "cases.json"), "utf8")).cases.map((c) => [c.id, c]));
    const results = source.results.map((row) => {
      if (row.status !== "ok") return row;
      const checks = gradeConversation(byId.get(row.id), row.turns);
      return { ...row, hard: checks.hard, style: checks.style, pass: checks.hard.length === 0 && (row.verdict ? row.verdict.pass : true) };
    });
    const regradeOptions = { ...source.options, showHoldout: options.showHoldout };
    const summary = summarize(results, regradeOptions);
    const out = options.regrade.replace(/\.json$/, "-regraded");
    fs.writeFileSync(`${out}.json`, JSON.stringify({ options: regradeOptions, regradedFrom: path.basename(options.regrade), summary, results }, null, 2));
    fs.writeFileSync(`${out}.md`, summary);
    console.log(summary);
    return;
  }

  if (options.list) {
    for (const caseDef of cases) {
      const turns = caseDef.turns.map((t) => (typeof t === "string" ? t : t.text ?? `[${JSON.stringify(t)}]`)).join(" → ");
      console.log(`${caseDef.id.padEnd(30)} ${caseDef.holdout ? "H" : " "} ${caseDef.tags.join(",").padEnd(34)} ${turns}`);
    }
    console.log(`\n${cases.length} cases, ${cases.filter((c) => c.holdout).length} holdout, ${cases.reduce((n, c) => n + c.turns.filter((t) => typeof t === "string" || t.text).length, 0)} visitor messages.`);
    return;
  }
  if (cases.length === 0) throw new Error("No cases match.");
  if (!process.env.EVAL_SECRET) throw new Error("EVAL_SECRET is missing. Run with node --env-file=.env.local.");
  const headers = { "x-eval-key": process.env.EVAL_SECRET };

  let judge = null;
  if (options.judge) {
    if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is missing (the judge needs it).");
    const response = await fetch(`${options.url}/api/chat/eval-context`, { method: "POST", headers }).catch((error) => {
      throw new Error(error.cause?.code === "ECONNREFUSED" ? "Can't reach the dev server. Is `npm run dev` running?" : String(error));
    });
    if (!response.ok) throw new Error(`eval-context returned ${response.status}: is this the dev server, with EVAL_SECRET set?`);
    judge = createJudge({ reference: await response.json() });
  }

  const resultsDir = path.join(EVAL_DIR, "results");
  fs.mkdirSync(resultsDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const jsonlPath = path.join(resultsDir, `${stamp}.jsonl`);

  const jobs = cases.flatMap((caseDef) => Array.from({ length: options.repeat }, (_, rep) => ({ caseDef, rep })));
  console.log(`Running ${jobs.length} conversation(s) against ${options.url}${judge ? ` with the ${JUDGE_MODEL} judge` : " without the judge"}…`);

  let aborted = null;
  let spent = 0;
  const results = await runAll(
    jobs,
    async ({ caseDef, rep }) => {
      if (aborted) return { id: caseDef.id, rep, tags: caseDef.tags, holdout: Boolean(caseDef.holdout), status: "error", pass: false, error: `skipped: ${aborted}` };
      const result = await runJob(caseDef, rep, { options, headers, judge });
      spent += (result.milaCostUsd ?? 0) + (result.judgeCostUsd ?? 0);
      // Quick answers mode means the AI is unavailable (most likely the Console spend cap): stop spending.
      if (result.status === "error" && /quick answers mode|dev server not reachable/.test(result.error)) aborted = result.error;
      if (options.maxCost !== null && spent >= options.maxCost) aborted ??= `--max-cost $${options.maxCost} reached ($${spent.toFixed(3)} spent)`;
      return result;
    },
    options.concurrency,
    (result, count) => {
      fs.appendFileSync(jsonlPath, `${JSON.stringify(result)}\n`);
      const mark = result.status !== "ok" ? "ERR " : result.pass ? "pass" : "FAIL";
      const cost = (result.milaCostUsd ?? 0) + (result.judgeCostUsd ?? 0);
      console.log(`[${String(count).padStart(3)}/${jobs.length}] ${mark} ${result.id}${options.repeat > 1 ? ` #${result.rep + 1}` : ""} ${result.status === "ok" ? `$${cost.toFixed(3)} ${result.seconds}s` : result.error ?? result.judgeError}`);
    },
  );

  const order = new Map(jobs.map(({ caseDef, rep }, index) => [`${caseDef.id}#${rep}`, index]));
  results.sort((a, b) => order.get(`${a.id}#${a.rep}`) - order.get(`${b.id}#${b.rep}`));
  const summary = summarize(results, options);
  fs.writeFileSync(path.join(resultsDir, `${stamp}.json`), JSON.stringify({ options, summary, results }, null, 2));
  fs.writeFileSync(path.join(resultsDir, `${stamp}.md`), summary);
  const transcripts = writeTranscripts(path.join(resultsDir, `${stamp}.json`));
  console.log(`\n${summary}`);
  console.log(`Saved: ${path.relative(process.cwd(), path.join(resultsDir, `${stamp}.json`))} (and .md)`);
  console.log(`Transcripts: ${path.relative(process.cwd(), transcripts)}`);
  if (aborted) {
    console.error(`\nStopped early: ${aborted}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(String(error.message ?? error));
  process.exitCode = 1;
});
