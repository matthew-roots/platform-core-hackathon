import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [react(), tsconfigPaths()],
  define: {
    "process.env": "import.meta.env",
    global: "globalThis",
  },
  build: {
    lib: {
      entry: "src/index.ts",
      name: "AppShell",
      fileName: (format) => `app-shell.${format}.js`,
    },
    rollupOptions: {
      external: ["react", "react-dom"],
      output: {
        globals: {
          react: "React",
          "react-dom": "ReactDOM",
        },
      },
    },
  },
  server: {
    port: 5173,
  },
});
