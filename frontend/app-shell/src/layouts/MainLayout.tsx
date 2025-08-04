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
    <div>
      <Header />
      <Outlet />
      <Footer />
    </div>
  );
};

export default MainLayout;
