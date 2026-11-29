import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = path.dirname(fileURLToPath(import.meta.url));

// Unit tests for the parts that must stay deterministic (Tech.md 14).
// Tests sit next to the code as *.test.ts and run in Node.
export default defineConfig({
  resolve: {
    alias: [
      // `server-only` throws outside a React Server environment; tests are server code.
      { find: /^server-only$/, replacement: path.join(root, "test/server-only.ts") },
      { find: /^@\//, replacement: `${root}/` },
    ],
  },
  test: {
    environment: "node",
    include: ["**/*.test.ts"],
    exclude: ["node_modules/**", ".next/**"],
  },
});
