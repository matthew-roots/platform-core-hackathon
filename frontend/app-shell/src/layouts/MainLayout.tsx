import React from "react";
import { Outlet } from "react-router-dom";
import { Header } from "../components/Header";
import { Footer } from "../components/Footer";

/**
 * MainLayout - Primary application layout
 *
 * Provides consistent structure across all pages:
 * - Global navigation header
 * - Main content area (rendered via Outlet)
 * - Footer with system information
 */
export const MainLayout: React.FC = () => {
  return (
    <div className="min-h-screen flex flex-col">
      {/* Global Header */}
      <Header />

      {/* Main Content Area */}
      <main className="flex-1 p-6 bg-white">
        <div className="max-w-7xl mx-auto">
          {/* This is where individual pages will render */}
          <Outlet />
        </div>
      </main>

      {/* Global Footer */}
      <Footer />
    </div>
  );
};

export default MainLayout;
