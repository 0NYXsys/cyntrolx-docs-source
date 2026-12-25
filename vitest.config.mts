// CyntrolX Docs - unit and integration tests for the first-party modules.
//   npm test                      unit tests (no services needed)
//   TEST_DATABASE_URL=... TEST_REDIS_URL=... npm test   adds integration tests
import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  // The app's tsconfig preserves JSX for Next.js; tests compile it here.
  oxc: { jsx: { runtime: "automatic" } },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    testTimeout: 20000,
    hookTimeout: 30000,
    fileParallelism: false,
  },
});
