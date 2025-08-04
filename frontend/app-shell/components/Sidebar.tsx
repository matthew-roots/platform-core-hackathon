import React from "react";
import { Link, useLocation } from "react-router-dom";
import { useGlobalContext } from "../context/GlobalContext";

/**
 * Sidebar - Application navigation sidebar
 *
 * Features:
 * - Contextual navigation based on current route
 * - Collapsible/expandable
 * - Role-based menu items
 * - Search functionality
 */
export const Sidebar: React.FC = () => {
  const { state } = useGlobalContext();
  const location = useLocation();

  const isActive = (path: string) => {
    return (
      location.pathname === path || location.pathname.startsWith(path + "/")
    );
  };

  const navItems = [
    { path: "/", label: "Dashboard", icon: "🏠", enabled: true },
    { path: "/hello", label: "Hello World", icon: "👋", enabled: true },
    { path: "/tenants", label: "Tenants", icon: "🏢", enabled: true },
    { path: "/work-items", label: "Work Items", icon: "📋", enabled: true },
    { path: "/permissions", label: "Permissions", icon: "🔐", enabled: true },
    {
      path: "/identity",
      label: "Identity",
      icon: "👤",
      enabled: state.featureFlags["advanced-permissions"],
    },
    {
      path: "/analytics",
      label: "Analytics",
      icon: "📊",
      enabled: state.featureFlags["beta-features"],
    },
  ];

  const enabledNavItems = navItems.filter((item) => item.enabled);

  if (state.ui.sidebarCollapsed) {
    return (
      <aside className="w-16 bg-gray-900 text-white flex flex-col">
        <div className="p-4">
          <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center">
            <span className="text-sm font-bold">R</span>
          </div>
        </div>
        <nav className="flex-1">
          <ul className="space-y-2 px-2">
            {enabledNavItems.map((item) => (
              <li key={item.path}>
                <Link
                  to={item.path}
                  className={`
                    block p-3 rounded-lg transition-colors duration-200 text-center
                    ${
                      isActive(item.path)
                        ? "bg-blue-600 text-white"
                        : "text-gray-300 hover:bg-gray-800 hover:text-white"
                    }
                  `}
                  title={item.label}
                >
                  <span className="text-xl">{item.icon}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
    );
  }

  return (
    <aside className="w-64 bg-gray-900 text-white flex flex-col">
      {/* Sidebar Header */}
      <div className="p-6 border-b border-gray-700">
        <div className="flex items-center space-x-3">
          <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center">
            <span className="text-sm font-bold">R</span>
          </div>
          <div>
            <h2 className="text-lg font-semibold">Navigation</h2>
            <p className="text-xs text-gray-400">Platform v1.0.0</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-4">
        <ul className="space-y-2">
          {enabledNavItems.map((item) => (
            <li key={item.path}>
              <Link
                to={item.path}
                className={`
                  flex items-center space-x-3 p-3 rounded-lg transition-colors duration-200
                  ${
                    isActive(item.path)
                      ? "bg-blue-600 text-white"
                      : "text-gray-300 hover:bg-gray-800 hover:text-white"
                  }
                `}
              >
                <span className="text-xl">{item.icon}</span>
                <span className="font-medium">{item.label}</span>
              </Link>
            </li>
          ))}
        </ul>

        {/* Feature Flag Indicator */}
        {Object.keys(state.featureFlags).length > 0 && (
          <div className="mt-8 p-3 bg-gray-800 rounded-lg">
            <h4 className="text-sm font-medium text-gray-300 mb-2">
              Feature Flags
            </h4>
            <div className="space-y-1">
              {Object.entries(state.featureFlags).map(([flag, enabled]) => (
                <div
                  key={flag}
                  className="flex items-center justify-between text-xs"
                >
                  <span className="text-gray-400 truncate">{flag}</span>
                  <span className={enabled ? "text-green-400" : "text-red-400"}>
                    {enabled ? "●" : "○"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </nav>

      {/* Sidebar Footer */}
      <div className="p-4 border-t border-gray-700">
        <div className="text-xs text-gray-400 text-center">
          {state.user.email || "Not signed in"}
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
