import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@/": fileURLToPath(new URL("./src/", import.meta.url)),
      // Next.js guards server modules with this import; in tests it is a no-op.
      "server-only": fileURLToPath(new URL("./test/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    env: { BETTER_AUTH_SECRET: "test-secret" },
    // Each database test file boots its own in-memory Postgres (PGlite).
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
