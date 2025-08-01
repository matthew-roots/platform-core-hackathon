/// <reference types="vitest/config" />

import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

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
  },
  plugins: [tsconfigPaths()],
});
