import { Link, useLocation } from "react-router";
import RootsLogo from "../../app-shell/components/RootsLogo";
import { User01, ChevronDown } from "@untitledui/icons";

export default function Header() {
  const location = useLocation();
  
  // Helper function to check if current route is active
  const isActiveRoute = (path: string) => {
    return location.pathname === path || location.pathname.startsWith(path + '/');
  };

  return (
    <header className="w-full h-16 bg-white border-b border-gray-200 flex items-center px-6 relative z-[9999] shadow-sm">
      <div className="flex items-center justify-between w-full">
        {/* Left Section */}
        <div className="flex items-center flex-1">
          <Link to="/" className="flex items-center hover:opacity-80 transition-opacity">
            <div className="h-8 w-auto max-w-28">
              <RootsLogo />
            </div>
          </Link>
          
          {/* Tenant Selector */}
          <div className="ml-6">
            <button 
              className="group relative px-4 py-2 bg-gray-50 rounded-2xl border border-gray-300 text-sm text-gray-700 font-mono hover:border-gray-400 hover:bg-gray-100 transition-colors cursor-pointer flex items-center space-x-2"
            >
              <span>Current Tenant</span>
              <ChevronDown className="w-4 h-4 text-gray-400" />
              {/* Fast tooltip */}
              <div className="absolute top-full left-0 mt-2 px-2 py-1 bg-gray-800 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity duration-100 pointer-events-none whitespace-nowrap z-[10000]">
                Tenant Selector coming soon
                <div className="absolute bottom-full left-4 border-4 border-transparent border-b-gray-800"></div>
              </div>
            </button>
          </div>
        </div>

        {/* Center Navigation */}
        <nav className="flex items-center space-x-8 absolute left-1/2 transform -translate-x-1/2">
          <Link
            to="/canvas"
            className={`text-sm font-medium transition-colors hover:text-gray-900 ${
              isActiveRoute("/canvas") 
                ? "text-gray-900 border-b-2 border-purple-600 pb-1" 
                : "text-gray-600"
            }`}
          >
            Canvas
          </Link>
          <Link
            to="/items"
            className={`text-sm font-medium transition-colors hover:text-gray-900 ${
              isActiveRoute("/items") 
                ? "text-gray-900 border-b-2 border-purple-600 pb-1" 
                : "text-gray-600"
            }`}
          >
            Items
          </Link>
          <Link
            to="/analytics"
            className={`text-sm font-medium transition-colors hover:text-gray-900 ${
              isActiveRoute("/analytics") 
                ? "text-gray-900 border-b-2 border-purple-600 pb-1" 
                : "text-gray-600"
            }`}
          >
            Analytics
          </Link>
          <Link
            to="/user-management"
            className={`text-sm font-medium transition-colors hover:text-gray-900 ${
              isActiveRoute("/user-management") 
                ? "text-gray-900 border-b-2 border-purple-600 pb-1" 
                : "text-gray-600"
            }`}
          >
            User Management
          </Link>
        </nav>

        {/* Right Section */}
        <div className="flex items-center justify-end flex-1">
          <button 
            className="group relative w-8 h-8 bg-purple-600 rounded-full flex items-center justify-center hover:bg-purple-700 transition-colors cursor-pointer"
          >
            <User01 className="w-4 h-4 text-white" />
            {/* Fast tooltip */}
            <div className="absolute top-full right-0 mt-2 px-2 py-1 bg-gray-800 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity duration-100 pointer-events-none whitespace-nowrap z-[10000]">
              User Profile coming soon
              <div className="absolute bottom-full right-2 border-4 border-transparent border-b-gray-800"></div>
            </div>
          </button>
        </div>
      </div>
    </header>
  );
}
