import React from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { BrowserRouter } from "react-router-dom";
import { AppRouter } from "./router/AppRouter";
import { FeatureFlagProvider } from "./providers/FeatureFlagProvider";
import { queryClient } from "./providers/QueryClient";
import "./styles/global.css";

export interface AppShellProps {
  children?: React.ReactNode;
}

/**
 * App Shell - Core application wrapper providing:
 * - React Query for API state management
 * - React Router for navigation
 * - LaunchDarkly for feature flags
 * - Global context management
 * - Performance monitoring
 */
export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  return (
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <FeatureFlagProvider>
          <div id="app-shell">
            <AppRouter />
            {children}
          </div>
          <ReactQueryDevtools initialIsOpen={false} />
        </FeatureFlagProvider>
      </QueryClientProvider>
    </BrowserRouter>
  );
};

export default AppShell;
