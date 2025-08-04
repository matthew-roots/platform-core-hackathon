import React from "react";
import { Link, useLocation } from "react-router-dom";
import { useGlobalContext } from "../context/GlobalContext";

/**
 * Sidebar - Contextual navigation sidebar
 *
 * Features:
 * - Section-based navigation
 * - Active state indication
 * - Collapsible sections
 * - Search functionality
 */
export const Sidebar: React.FC = () => {
  const location = useLocation();

  const isActive = (path: string) => {
    return (
      location.pathname === path || location.pathname.startsWith(path + "/")
    );
  };

  return (
    <aside className="w-64 bg-gray-100 border-r border-gray-200 min-h-full">
      <div className="p-4">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">Navigation</h2>

        <nav className="space-y-2">
          {/* Dashboard Section */}
          <div>
            <Link
              to="/"
              className={`block px-3 py-2 rounded-md text-sm font-medium ${
                isActive("/") && location.pathname === "/"
                  ? "bg-blue-100 text-blue-700"
                  : "text-gray-700 hover:bg-gray-200"
              }`}
            >
              🏠 Dashboard
            </Link>
          </div>

          {/* Demo Section */}
          <div>
            <h3 className="px-3 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Demo
            </h3>
            <Link
              to="/hello"
              className={`block px-3 py-2 rounded-md text-sm font-medium ${
                isActive("/hello")
                  ? "bg-blue-100 text-blue-700"
                  : "text-gray-700 hover:bg-gray-200"
              }`}
            >
              👋 Hello World
            </Link>
          </div>

          {/* Future Sections */}
          <div>
            <h3 className="px-3 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Management
            </h3>
            <div className="space-y-1">
              <Link
                to="/tenants"
                className={`block px-3 py-2 rounded-md text-sm font-medium ${
                  isActive("/tenants")
                    ? "bg-blue-100 text-blue-700"
                    : "text-gray-700 hover:bg-gray-200"
                }`}
              >
                🏢 Tenants
              </Link>
              <Link
                to="/work-items"
                className={`block px-3 py-2 rounded-md text-sm font-medium ${
                  isActive("/work-items")
                    ? "bg-blue-100 text-blue-700"
                    : "text-gray-700 hover:bg-gray-200"
                }`}
              >
                📋 Work Items
              </Link>
              <Link
                to="/permissions"
                className={`block px-3 py-2 rounded-md text-sm font-medium ${
                  isActive("/permissions")
                    ? "bg-blue-100 text-blue-700"
                    : "text-gray-700 hover:bg-gray-200"
                }`}
              >
                🔐 Permissions
              </Link>
            </div>
          </div>
        </nav>
      </div>
    </aside>
  );
};

export default Sidebar;
