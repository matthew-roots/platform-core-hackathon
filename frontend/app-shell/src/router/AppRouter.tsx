import React from "react";
import { Routes, Route } from "react-router-dom";
import { MainLayout } from "../layouts/MainLayout";
import { HelloWorldPage } from "../../../routes/hello-world/HelloWorldPage";
import { NotFoundPage } from "../pages/NotFoundPage";

/**
 * AppRouter - Centralized routing configuration
 *
 * This demonstrates the micro-frontend approach where:
 * - Layouts are defined in app-shell
 * - Individual pages/routes are defined in frontend/routes/
 * - Feature-specific routes will be defined within service directories
 */
export const AppRouter: React.FC = () => {
  return (
    <Routes>
      {/* Main application routes with layout */}
      <Route path="/" element={<MainLayout />}>
        <Route index element={<HelloWorldPage />} />
        <Route path="hello" element={<HelloWorldPage />} />

        {/* Future routes will be added here */}
        {/* Example:
        <Route path="tenants/*" element={<TenantRoutes />} />
        <Route path="work-items/*" element={<WorkItemRoutes />} />
        <Route path="permissions/*" element={<PermissionRoutes />} />
        */}
      </Route>

      {/* Error boundaries and fallbacks */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
};

export default AppRouter;
