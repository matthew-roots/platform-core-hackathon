/// <reference types="vitest/config" />

import { mergeConfig } from "vite";
import {
  defineConfig,
  coverageConfigDefaults,
  ViteUserConfig,
} from "vitest/config";
import globalConfig from "../vite.config";

export default mergeConfig(
  globalConfig as ViteUserConfig,
  defineConfig({
    test: {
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
          "db/client/**",
          "db/seed*",
          "db/clients/",
          "prisma.config.ts",
          "config/*.ts",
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
      setupFiles: ["./vitest.setup.ts"],
    },
  }) as ViteUserConfig,
);
