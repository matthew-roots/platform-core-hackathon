import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { BrowserRouter } from "react-router-dom";
import { LDProvider } from "launchdarkly-react-client-sdk";
import { AppRouter } from "./router/AppRouter";
import { GlobalContextProvider } from "./context/GlobalContext";
import { FeatureFlagProvider } from "./providers/FeatureFlagProvider";
import "./styles/global.css";

// Create a client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      gcTime: 1000 * 60 * 10, // 10 minutes
      retry: 2,
      refetchOnWindowFocus: false,
    },
  },
});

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
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <GlobalContextProvider>
          <FeatureFlagProvider>
            <div id="app-shell" className="min-h-screen bg-gray-50">
              <AppRouter />
              {children}
            </div>
            <ReactQueryDevtools initialIsOpen={false} />
          </FeatureFlagProvider>
        </GlobalContextProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
};

export default AppShell;
