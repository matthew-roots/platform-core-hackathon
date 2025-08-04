import React from "react";
import { Link } from "react-router-dom";

/**
 * Header - Global application header
 *
 * Features:
 * - Platform branding
 * - User authentication status
 * - Global navigation links
 * - Settings and profile access
 */
export const Header: React.FC = () => {
  return (
    <header className="bg-blue-600 text-white shadow-lg">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Logo and Brand */}
          <div className="flex items-center">
            <Link to="/" className="flex items-center space-x-2">
              <div className="w-8 h-8 bg-white rounded-full flex items-center justify-center">
                <span className="text-blue-600 font-bold text-sm">R</span>
              </div>
              <span className="text-xl font-semibold">Roots Platform</span>
            </Link>
          </div>

          {/* Navigation */}
          <nav className="hidden md:flex space-x-8">
            <Link
              to="/"
              className="hover:text-blue-200 transition-colors duration-200"
            >
              Dashboard
            </Link>
            <Link
              to="/tenants"
              className="hover:text-blue-200 transition-colors duration-200"
            >
              Tenants
            </Link>
            <Link
              to="/work-items"
              className="hover:text-blue-200 transition-colors duration-200"
            >
              Work Items
            </Link>
            <Link
              to="/permissions"
              className="hover:text-blue-200 transition-colors duration-200"
            >
              Permissions
            </Link>
          </nav>

          {/* User Menu */}
          <div className="flex items-center space-x-4">
            <button className="hover:text-blue-200 transition-colors duration-200">
              <span className="sr-only">Notifications</span>🔔
            </button>
            <div className="w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center">
              <span className="text-sm font-medium">U</span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};

export default Header;
