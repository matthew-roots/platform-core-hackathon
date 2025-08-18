// App Shell - Core frontend infrastructure
export { AppShell, default as AppShellDefault } from "./AppShell";

// Layouts
export { MainLayout } from "./layouts/MainLayout";

// Components
export { Header } from "./components/Header";
export { Footer } from "./components/Footer";

export { FeatureFlagProvider } from "./providers/FeatureFlagProvider";

export { authStore } from "./stores/AuthStore";

// Pages
export { NotFoundPage } from "./pages/NotFoundPage";

// Hooks
export {
  useFeatureFlags,
  useFeatureFlag,
} from "./hooks/useFeatureFlags";

// Router
export { AppRouter } from "./router/AppRouter";
