import { Link } from "react-router";
import RootsLogo from "../../app-shell/components/RootsLogo";
import { User01, ChevronDown } from "@untitledui/icons";
import { Tooltip, TooltipTrigger } from "../base/tooltip/tooltip";
import NavLink from "../ui/NavLink";

export default function Header() {
  const navigationItems = [
    { to: "/dashboard", label: "Dashboard" },
    { to: "/canvas", label: "Canvas" },
    { to: "/items", label: "Items" },
    { to: "/analytics", label: "Analytics" },
    { to: "/user-management", label: "User Management" },
  ];

  return (
    <header className="w-full h-16 bg-white border-b border-gray-300 flex items-center px-6 relative z-50">
      <div className="flex items-center w-full">
        {/* Left Section - Logo and Navigation */}
        <div className="flex items-center">
          <Link
            to="/"
            className="flex items-center hover:opacity-80 transition-opacity"
          >
            <div className="h-8 w-auto max-w-28 drop-shadow-md">
              <RootsLogo />
            </div>
          </Link>

          {/* Navigation next to logo */}
          <nav className="flex items-center space-x-8 ml-8">
            {navigationItems.map((item) => (
              <NavLink key={item.to} to={item.to}>
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>

        {/* Right Section - Current Organization and User Icon */}
        <div className="flex items-center space-x-4 ml-auto">
          {/* Organization Selector */}
          <Tooltip title="Organization Selector coming soon" placement="bottom">
            <TooltipTrigger className="px-4 py-2 bg-white border-2 border-gray-200 rounded-lg text-sm text-gray-700 font-mono hover:border-gray-400 hover:bg-gray-50 transition-colors cursor-pointer flex items-center space-x-2">
              <span>Current Organization</span>
              <ChevronDown className="w-4 h-4 text-gray-400" />
            </TooltipTrigger>
          </Tooltip>

          <Tooltip title="User Profile coming soon" placement="bottom">
            <TooltipTrigger className="w-8 h-8 bg-purple-600 rounded-full flex items-center justify-center hover:bg-purple-700 transition-colors cursor-pointer drop-shadow-md">
              <User01 className="w-4 h-4 text-white" />
            </TooltipTrigger>
          </Tooltip>
        </div>
      </div>
    </header>
  );
}
