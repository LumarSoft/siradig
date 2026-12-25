import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      // Only meaningful inside the Next.js bundler.
      "server-only": path.resolve(import.meta.dirname, "tests/empty.ts"),
    },
  },
  test: { environment: "node", globalSetup: "./tests/setup.ts", testTimeout: 20_000, hookTimeout: 20_000 },
});
