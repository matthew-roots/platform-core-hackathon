import React from "react";

/**
 * Footer - Global application footer
 *
 * Features:
 * - System information
 * - Version details
 * - Links to documentation
 * - Support contact
 */
export const Footer: React.FC = () => {
  return (
    <footer className="bg-gray-800 text-gray-300 py-4 px-6 border-t border-gray-700">
      <div className="max-w-7xl mx-auto flex justify-between items-center text-sm">
        <div className="flex items-center space-x-4">
          <span>© 2025 Roots Automation Platform</span>
          <span className="text-gray-500">|</span>
          <span>Version 1.0.0</span>
        </div>

        <div className="flex items-center space-x-4">
          <a
            href="/docs"
            className="hover:text-white transition-colors duration-200"
          >
            Documentation
          </a>
          <span className="text-gray-500">|</span>
          <a
            href="/support"
            className="hover:text-white transition-colors duration-200"
          >
            Support
          </a>
          <span className="text-gray-500">|</span>
          <span className="text-green-400">● System Healthy</span>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
