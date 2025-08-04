import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";
import { resolve } from "path";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tsconfigPaths(), // This enables path mapping from tsconfig.json
  ],

  // Development server configuration
  server: {
    port: 3000,
    host: true, // Allow external connections
    open: true, // Open browser on server start
  },

  // Build configuration
  build: {
    outDir: "dist",
    sourcemap: true,
    // Generate separate chunks for better caching
    rollupOptions: {
      output: {
        manualChunks: {
          // Vendor chunk for React and related libraries
          react: ["react", "react-dom"],
          // Router chunk
          router: ["react-router"],
          // Query chunk
          query: ["@tanstack/react-query"],
          // Feature flags chunk
          flags: ["launchdarkly-react-client-sdk"],
          // State management chunk
          state: ["xstate", "@xstate/react", "@xstate/store"],
        },
      },
    },
  },

  // Resolve configuration
  resolve: {
    alias: {
      "@": resolve(__dirname, "./src"),
      "@/app-shell": resolve(__dirname, "./app-shell/src"),
      "@/components": resolve(__dirname, "./components"),
      "@/hooks": resolve(__dirname, "./hooks"),
      "@/routes": resolve(__dirname, "./routes"),
      "@/styles": resolve(__dirname, "./styles"),
      "@platform/types": resolve(__dirname, "../types"),
      "@platform/libraries": resolve(__dirname, "../libraries"),
    },
  },

  // Environment variables
  define: {
    // Make sure environment variables are properly typed
    __DEV__: JSON.stringify(process.env.NODE_ENV === "development"),
  },

  // Optimization
  optimizeDeps: {
    include: ["react", "react-dom", "react-router-dom"],
  },
});
