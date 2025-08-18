import React from "react";
import { Link } from "react-router-dom";
import RootsLogo from "./RootsLogo";

/**
 * Header - Global application header with Roots branding and navigation
 */
export const Header: React.FC = () => {
  return (
    <header>
      <div>
        <div>
          {/* Logo and Brand */}
          <div>
            <Link to="/">
              <RootsLogo />
            </Link>
          </div>

          {/* Navigation */}
          <nav>
            <Link to="/hello">Example</Link>
            {" | "}
            <Link to="/projects">Projects</Link>
            {" | "}
            <Link to="/documents">Documents</Link>
            {" | "}
            <Link to="/tasks">Agentic</Link>
            {" | "}
            <Link to="/reports">Reports</Link>
          </nav>
        </div>
      </div>
    </header>
  );
};

export default Header;
