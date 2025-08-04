import React, { useState } from "react";
import { useGlobalContext } from "../../app-shell/src/context/GlobalContext";

/**
 * HelloWorldPage - Demonstration page showing micro-frontend approach
 *
 * This page demonstrates:
 * - How individual pages can be defined in frontend/routes/
 * - Integration with app-shell's global context
 * - Feature flag usage
 * - URL state management (via search params)
 * - Consistent page structure
 */
export const HelloWorldPage: React.FC = () => {
  const { state, dispatch } = useGlobalContext();
  const [counter, setCounter] = useState(0);

  const handleToggleTheme = () => {
    dispatch({
      type: "SET_UI",
      payload: { theme: state.ui.theme === "light" ? "dark" : "light" },
    });
  };

  const handleToggleSidebar = () => {
    dispatch({ type: "TOGGLE_SIDEBAR" });
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="page-header">
        <h1 className="page-title">👋 Hello World</h1>
        <p className="page-subtitle">
          Welcome to the Roots Platform! This page demonstrates the
          micro-frontend architecture.
        </p>
      </div>

      {/* Demonstration Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Global State Demo */}
        <div className="bg-white p-6 rounded-lg shadow-md">
          <h3 className="text-lg font-semibold mb-4">🌐 Global State</h3>
          <div className="space-y-2 text-sm">
            <p>
              <strong>Theme:</strong> {state.ui.theme}
            </p>
            <p>
              <strong>Sidebar:</strong>{" "}
              {state.ui.sidebarCollapsed ? "Collapsed" : "Expanded"}
            </p>
            <p>
              <strong>Loading:</strong> {state.ui.loading ? "Yes" : "No"}
            </p>
          </div>
          <div className="mt-4 space-x-2">
            <button
              onClick={handleToggleTheme}
              className="px-3 py-1 bg-blue-500 text-white text-sm rounded hover:bg-blue-600"
            >
              Toggle Theme
            </button>
            <button
              onClick={handleToggleSidebar}
              className="px-3 py-1 bg-green-500 text-white text-sm rounded hover:bg-green-600"
            >
              Toggle Sidebar
            </button>
          </div>
        </div>

        {/* Feature Flags Demo */}
        <div className="bg-white p-6 rounded-lg shadow-md">
          <h3 className="text-lg font-semibold mb-4">🚩 Feature Flags</h3>
          <div className="space-y-2 text-sm">
            {Object.entries(state.featureFlags).length > 0 ? (
              Object.entries(state.featureFlags).map(([flag, enabled]) => (
                <p key={flag}>
                  <strong>{flag}:</strong>{" "}
                  {enabled ? "✅ Enabled" : "❌ Disabled"}
                </p>
              ))
            ) : (
              <p className="text-gray-500">No feature flags configured</p>
            )}
          </div>
        </div>

        {/* Local State Demo */}
        <div className="bg-white p-6 rounded-lg shadow-md">
          <h3 className="text-lg font-semibold mb-4">🔢 Local State</h3>
          <div className="text-center">
            <p className="text-3xl font-bold text-blue-600 mb-4">{counter}</p>
            <div className="space-x-2">
              <button
                onClick={() => setCounter((c) => c - 1)}
                className="px-3 py-1 bg-red-500 text-white text-sm rounded hover:bg-red-600"
              >
                -
              </button>
              <button
                onClick={() => setCounter((c) => c + 1)}
                className="px-3 py-1 bg-green-500 text-white text-sm rounded hover:bg-green-600"
              >
                +
              </button>
              <button
                onClick={() => setCounter(0)}
                className="px-3 py-1 bg-gray-500 text-white text-sm rounded hover:bg-gray-600"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Architecture Information */}
      <div className="bg-blue-50 p-6 rounded-lg">
        <h3 className="text-lg font-semibold mb-4">🏗️ Architecture Overview</h3>
        <div className="space-y-4 text-sm">
          <div>
            <h4 className="font-medium">Micro-Frontend Approach:</h4>
            <ul className="list-disc list-inside mt-2 space-y-1 text-gray-700">
              <li>
                This page is defined in{" "}
                <code>frontend/routes/hello-world/</code>
              </li>
              <li>It uses the app-shell's layout and global context</li>
              <li>
                Individual services will have their own routes in{" "}
                <code>services/[service]/frontend/</code>
              </li>
              <li>All routing is centralized in the app-shell's AppRouter</li>
            </ul>
          </div>

          <div>
            <h4 className="font-medium">Key Features:</h4>
            <ul className="list-disc list-inside mt-2 space-y-1 text-gray-700">
              <li>Feature flag integration with LaunchDarkly</li>
              <li>Global state management with React Context</li>
              <li>URL state management via React Router</li>
              <li>Consistent layouts and components</li>
              <li>TypeScript throughout</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Quick Links */}
      <div className="bg-gray-50 p-6 rounded-lg">
        <h3 className="text-lg font-semibold mb-4">🔗 Quick Links</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <a
            href="/tenants"
            className="block p-3 bg-white rounded border hover:shadow-md transition-shadow"
          >
            <div className="text-center">
              <div className="text-2xl mb-2">🏢</div>
              <div className="text-sm font-medium">Tenants</div>
            </div>
          </a>
          <a
            href="/work-items"
            className="block p-3 bg-white rounded border hover:shadow-md transition-shadow"
          >
            <div className="text-center">
              <div className="text-2xl mb-2">📋</div>
              <div className="text-sm font-medium">Work Items</div>
            </div>
          </a>
          <a
            href="/permissions"
            className="block p-3 bg-white rounded border hover:shadow-md transition-shadow"
          >
            <div className="text-center">
              <div className="text-2xl mb-2">🔐</div>
              <div className="text-sm font-medium">Permissions</div>
            </div>
          </a>
          <a
            href="/docs"
            className="block p-3 bg-white rounded border hover:shadow-md transition-shadow"
          >
            <div className="text-center">
              <div className="text-2xl mb-2">📚</div>
              <div className="text-sm font-medium">Documentation</div>
            </div>
          </a>
        </div>
      </div>
    </div>
  );
};

export default HelloWorldPage;
