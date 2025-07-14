import { coverageConfigDefaults, defineConfig } from "vitest/config";
import { resolve } from "path";

export default defineConfig({
  test: {
    // testTimeout: 30000,
    // hookTimeout: 10000,
    // teardownTimeout: 5000,
    // isolate: true,
    // pool: "threads",
    // poolOptions: {
    //   threads: {
    //     singleThread: true,
    //   },
    // },

    globals: true,
    // see https://github.com/encoredev/encore/pull/1607/files
    fileParallelism: false,
    exclude: ["**/node_modules/**", "coverage/**"],
    reporters: ["default", ["junit"]],
    outputFile: {
      junit: "./coverage/test-report.xml",
    },
    coverage: {
      enabled: true,
      provider: "v8",
      reporter: ["cobertura", "text"],
      exclude: [
        // ".encore/**",
        "encore.gen/**",
        "src/db/client/**",
        "src/db/seed*",
        "src/db/clients/",
        "src/db/kysely/",
        "prisma.config.ts",
        "src/config/*.ts",
        ...coverageConfigDefaults.exclude,
      ],
      // thresholds: {
      //   global: {
      //     branches: 80,
      //     functions: 80,
      //     lines: 80,
      //     statements: 80,
      //   },
      // },
    },
    setupFiles: [
      "./tests/setup/vitest.setup.ts",
      "./src/work-item/__tests__/setup.ts",
    ],
  },
  resolve: {
    alias: {
      "@": resolve(__dirname, "./src"),
      "!tests": resolve(__dirname, "./tests"),
      "~encore": resolve(__dirname, "./encore.gen"),
    },
  },
});
