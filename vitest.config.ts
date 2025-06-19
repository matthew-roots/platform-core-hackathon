import { defineConfig } from "vitest/config";
import { resolve } from "path";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}"],
    exclude: ["node_modules", "dist", "tests/e2e/**"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
      exclude: [
        "node_modules/",
        "src/db/migrations/",
        "encore.gen/",
        "**/*.d.ts",
        "**/*.test.ts",
        "**/*.spec.ts",
        "src/db/seeders/",
        "vitest.config.ts",
        "vitest.e2e.config.ts",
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
    testTimeout: 30000,
    hookTimeout: 30000,
  },
  resolve: {
    alias: {
      "@": resolve(__dirname, "./src"),
      "!tests": resolve(__dirname, "./tests"),
      "~encore": resolve(__dirname, "./encore.gen"),
    },
  },
});
