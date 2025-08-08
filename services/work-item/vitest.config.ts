import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    setupFiles: ["./vitest.setup.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
      exclude: [
        "node_modules/**",
        "**/tests/**",
        "**/fixtures/**",
        "**/*.config.ts",
        "**/encore.service.ts",
        "**/app.ts",
      ],
      thresholds: {
        branches: 80,
        functions: 80,
        lines: 80,
        statements: 80,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "../../../"),
      "@/work-item": path.resolve(__dirname, "./"),
      "@/tests": path.resolve(__dirname, "../../../tests"),
      "@roots-ai/platform-types": path.resolve(__dirname, "../../../types"),
      "@roots-ai/platform-libraries": path.resolve(__dirname, "../../../libs"),
      "@roots-ai/platform-services": path.resolve(__dirname, "../../../services"),
    },
  },
});