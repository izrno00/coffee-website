// Counts the tokens in Mila's knowledge and catalogue (Chat-roadmap C1).
//
//   node --env-file=.env.local scripts/count-tokens.mjs
//
// Uses the real loaders in lib/business/ (placeholders rendered, comments
// stripped) and the Token Counting API with the model from config.json.
// Token counting is free; it needs ANTHROPIC_API_KEY.

import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import Anthropic from "@anthropic-ai/sdk";

// Let Node load the app's TypeScript modules: stub `server-only`, map the `@/`
// alias to the project root and add the `.ts` extension that bundlers infer.
const root = process.cwd();
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return { url: "data:text/javascript,", shortCircuit: true };

    let target;
    if (specifier.startsWith("@/")) {
      target = pathToFileURL(path.join(root, specifier.slice(2))).href;
    } else if (/^\.\.?\//.test(specifier) && context.parentURL?.startsWith("file:")) {
      target = new URL(specifier, context.parentURL).href;
    }
    if (target && !path.extname(fileURLToPath(target))) {
      for (const extension of [".ts", ".tsx"]) {
        if (existsSync(fileURLToPath(target) + extension)) {
          return { url: target + extension, shortCircuit: true };
        }
      }
    }
    return nextResolve(specifier, context);
  },
});

const { getConfig } = await import("../lib/business/config.ts");
const { getCatalogue, getFaqEntries, getKnowledge } = await import("../lib/business/knowledge.ts");

const model = getConfig().chat.model;
const knowledge = getKnowledge();
const catalogue = getCatalogue();
const client = new Anthropic();

async function count(text) {
  const result = await client.messages.countTokens({
    model,
    messages: [{ role: "user", content: text }],
  });
  return result.input_tokens;
}

const [knowledgeTokens, catalogueTokens, totalTokens] = await Promise.all([
  count(knowledge),
  count(catalogue),
  count(`${knowledge}\n\n${catalogue}`),
]);

const target = 10_000;
console.log(`Model: ${model}`);
console.log(`FAQ entries: ${getFaqEntries().length}`);
console.log(`Knowledge (5 files): ${knowledgeTokens.toLocaleString("en-US")} tokens, ${knowledge.length.toLocaleString("en-US")} characters`);
console.log(`Catalogue (${catalogue.match(/^### /gm).length} coffees): ${catalogueTokens.toLocaleString("en-US")} tokens`);
console.log(`Total: ${totalTokens.toLocaleString("en-US")} tokens (target about ${target.toLocaleString("en-US")})`);
if (totalTokens > target * 1.1) {
  console.log("Over the target: trim the knowledge before C2.");
  process.exitCode = 1;
}
