// App Shell - Core frontend infrastructure
export { AppShell, default as AppShellDefault } from "./AppShell";

// Layouts
export { MainLayout } from "./layouts/MainLayout";

// Components
export { Header } from "./components/Header";
export { Footer } from "./components/Footer";

// Context and Providers
export {
  GlobalContextProvider,
  useGlobalContext,
} from "./context/GlobalContext";
export { FeatureFlagProvider } from "./providers/FeatureFlagProvider";

// Pages
export { NotFoundPage } from "./pages/NotFoundPage";

// Hooks
export {
  useFeatureFlags,
  useFeatureFlag,
} from "./hooks/useFeatureFlags";

// Router
export { AppRouter } from "./router/AppRouter";

// Types
export type { GlobalState, GlobalAction } from "./context/GlobalContext";
