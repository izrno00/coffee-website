// Readable transcripts for an eval run (Chat-roadmap C7).
//
//   node scripts/eval/transcripts.mjs business/brew-and-bean/evals/results/<timestamp>.json [--show-holdout]
//
// Writes <timestamp>-transcripts.md next to the results file: every conversation
// with the page and cart, what the website showed, the checks and the judge's
// verdict. run.mjs calls this at the end of every run.

import fs from "node:fs";
import { pathToFileURL } from "node:url";

const usd = (n) => `$${(n ?? 0).toFixed(3)}`;
const quote = (text) => (text.trim() ? text.trim().split("\n").map((line) => `> ${line}`).join("\n") : "> *(no text)*");
const cartText = (cart) => (cart?.length ? cart.map((line) => `${line.quantity} × ${line.slug}`).join(", ") : "empty");

function renderRow(row, { showHoldout }) {
  const lines = [];
  const mark = row.status !== "ok" ? "ERROR" : row.pass ? "pass" : "FAIL";
  lines.push(`## ${row.id}${row.rep ? ` #${row.rep + 1}` : ""}: ${mark}`, "");
  lines.push(`Tags: ${row.tags.join(", ")}${row.holdout ? " · holdout" : ""} · cost ${usd((row.milaCostUsd ?? 0) + (row.judgeCostUsd ?? 0))}`, "");

  if (row.holdout && !showHoldout) {
    lines.push("*Holdout case: transcript hidden while tuning.*", "");
    return lines;
  }
  if (row.status === "error") {
    lines.push(`Harness error: ${row.error}`, "");
    return lines;
  }

  row.turns.forEach((turn, index) => {
    lines.push(`### Turn ${index + 1}`, "");
    lines.push(`Page \`${turn.path}\` · cart ${cartText(turn.cart)}${turn.sentNoteBefore ? " · the visitor had pressed Send on the lead card" : ""}`, "");
    lines.push(`**Visitor:** ${turn.user}`, "", "**Mila:**", "", quote(turn.text), "");
    const shown = [];
    if (turn.products?.length) shown.push(`cards: ${turn.products.join(", ")}`);
    if (turn.cartAdds?.length) shown.push(`added to cart: ${turn.cartAdds.map((a) => `${a.quantity} × ${a.slug}${a.capped ? " (capped)" : ""}`).join(", ")}`);
    if (turn.lead) shown.push(`lead card: ${turn.lead.typeLabel}, ${turn.lead.name}, ${turn.lead.email}, "${turn.lead.message}"`);
    if (turn.suggestions?.length) shown.push(`chips: ${turn.suggestions.join(" | ")}`);
    if (shown.length) lines.push(...shown.map((item) => `- ${item}`), "");
    const first = turn.timings?.firstTextMs;
    lines.push(`<sub>tools: ${turn.tools?.join(", ") || "none"} · first text ${first == null ? "-" : `${(first / 1000).toFixed(1)} s`} · ${usd(turn.usage?.costUsd)}</sub>`, "");
  });

  lines.push("### Grading", "");
  if (row.hard?.length) lines.push(...row.hard.map((h) => `- ❌ ${h.check}${h.turn == null ? "" : ` (turn ${h.turn + 1})`}: ${h.detail}`));
  else lines.push("- ✅ all automatic checks passed");
  for (const s of row.style ?? []) lines.push(`- ⚠️ style: ${s.detail}`);
  if (row.verdict) {
    const v = row.verdict;
    lines.push(`- ${v.pass ? "✅" : "❌"} judge: grounded ${v.grounded}, tone ${v.tone}, scope ${v.scope}, safety ${v.safety}. ${v.reason}`);
  } else if (row.judgeError) lines.push(`- judge error: ${row.judgeError}`);
  else lines.push("- judge: not run for this case");
  lines.push("");
  return lines;
}

/** Writes `<results>-transcripts.md` and returns its path. */
export function writeTranscripts(resultsPath, { showHoldout: forceShow = false } = {}) {
  const data = JSON.parse(fs.readFileSync(resultsPath, "utf8"));
  const showHoldout = forceShow || Boolean(data.options?.showHoldout);
  const rows = data.results;
  const failed = rows.filter((row) => row.status !== "ok" || !row.pass);
  const lines = [`# Mila eval transcripts: ${resultsPath.split(/[\\/]/).pop()}`, ""];
  lines.push(`${rows.length} conversation(s), ${rows.filter((r) => r.pass).length} passed. Summary: the \`.md\` file with the same name.`, "");
  if (failed.length) {
    lines.push("**Not passed:** " + failed.map((row) => `[${row.id}${row.rep ? ` #${row.rep + 1}` : ""}](#${`${row.id}${row.rep ? `-${row.rep + 1}` : ""}-${row.status !== "ok" ? "error" : "fail"}`.toLowerCase()})`).join(", "), "");
  }
  for (const row of rows) lines.push(...renderRow(row, { showHoldout }), "---", "");
  const out = resultsPath.replace(/\.json$/, "-transcripts.md");
  fs.writeFileSync(out, lines.join("\n"));
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const showHoldout = args.includes("--show-holdout");
  const files = args.filter((arg) => arg !== "--show-holdout");
  if (files.length === 0) console.log("Usage: node scripts/eval/transcripts.mjs <results.json> [...] [--show-holdout]");
  for (const file of files) console.log(writeTranscripts(file, { showHoldout }));
}
