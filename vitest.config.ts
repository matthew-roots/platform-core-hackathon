import { defineConfig } from "vitest/config";
import { resolve } from "path";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    coverage: {
      enabled: true,
      provider: "v8",
      reporter: ["text", "lcov"],
      exclude: [
        "encore.gen/",
        "tests/",
        "**/*.d.ts",
        "**/*.test.ts",
        "**/*.spec.ts",
        "src/db/seed*",
        "src/db/clients/",
        "src/db/kysely/",
        "prisma.config.ts",
        "vitest.config.ts",
        "src/config/*.ts",
      ],
      thresholds: {
        global: {
          branches: 80,
          functions: 80,
          lines: 80,
          statements: 80,
        },
      },
    },
    setupFiles: ["./tests/setup/vitest.setup.ts"],
  },
  resolve: {
    alias: {
      "@": resolve(__dirname, "./src"),
      "!tests": resolve(__dirname, "./tests"),
      "~encore": resolve(__dirname, "./encore.gen"),
    },
  },
});
