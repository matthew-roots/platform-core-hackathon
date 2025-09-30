import { useState, useEffect, useRef } from "react";
import { useSelector } from "@xstate/store/react";
import { User01, ChevronDown, LogOut01, Settings01 } from "@untitledui/icons";
import { Avatar } from "../base/avatar/avatar";
import { Tooltip, TooltipTrigger } from "../base/tooltip/tooltip";
import { authStore } from "../../app-shell/stores/AuthStore";
import { useNavigate } from "react-router";

interface UserBadgeProps {
  className?: string;
}

export default function UserBadge({ className = "" }: UserBadgeProps) {
  const authState = useSelector(authStore, (state) => state.context);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  // Close user menu when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        userMenuRef.current &&
        !userMenuRef.current.contains(event.target as Node)
      ) {
        setIsUserMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // Helper function to get user initials
  const getUserInitials = (name: string): string => {
    return name
      .split(" ")
      .map((word) => word.charAt(0).toUpperCase())
      .join("")
      .slice(0, 2); // Limit to 2 characters for avatar
  };

  const handleLogout = () => {
    // Clear the global state first for immediate UI feedback
    authStore.trigger.logout();
    authStore.trigger.logoutSuccess();
    setIsUserMenuOpen(false);

    // Navigate to logout route which will handle session/cookie cleanup and redirect
    navigate("/logout");
  };

  // Show loading state when auth is in loading state
  if (authState.isLoading) {
    return (
      <div
        className={`flex items-center space-x-2 px-3 py-2 bg-gray-100 border border-gray-200 rounded-lg ${className}`}
      >
        <div className="w-6 h-6 bg-gray-300 rounded-full animate-pulse"></div>
        <span className="text-sm text-gray-500 hidden sm:block">
          Loading...
        </span>
      </div>
    );
  }
  // If user is authenticated, show user badge with dropdown
  if (authState.isAuthenticated && authState.user) {
    return (
      <div className={`relative ${className}`} ref={userMenuRef}>
        <button
          onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
          className="flex items-center space-x-2 px-3 py-2 bg-white border border-gray-200 rounded-lg hover:border-gray-300 hover:bg-gray-50 transition-colors cursor-pointer"
          aria-label="User menu"
        >
          <Avatar
            size="sm"
            initials={getUserInitials(authState.user.name)}
            className="w-6 h-6"
          />
          <span className="text-sm font-medium text-gray-900 hidden sm:block">
            {authState.user.name}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-gray-400 transition-transform ${
              isUserMenuOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {/* User Dropdown Menu */}
        {isUserMenuOpen && (
          <div className="absolute right-0 top-full mt-2 w-56 bg-white border border-gray-200 rounded-lg shadow-lg z-[100]">
            <div className="px-4 py-3 border-b border-gray-100">
              <div className="flex items-center space-x-3">
                <Avatar
                  size="md"
                  initials={getUserInitials(authState.user.name)}
                  className="w-10 h-10"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">
                    {authState.user.name}
                  </p>
                  <p className="text-sm text-gray-500 truncate">
                    {authState.user.email}
                  </p>
                </div>
              </div>
            </div>

            <div className="py-1">
              <button
                onClick={() => setIsUserMenuOpen(false)}
                className="flex items-center w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
              >
                <Settings01 className="w-4 h-4 mr-3 text-gray-400" />
                Profile Settings
              </button>
              <button
                onClick={handleLogout}
                className="flex items-center w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
              >
                <LogOut01 className="w-4 h-4 mr-3 text-gray-400" />
                Sign Out
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // If not authenticated, show login options
  return (
    <div className={`flex items-center space-x-2 ${className}`}>
      {/* Temporary test login button for development */}

      <Tooltip title="Please sign in" placement="bottom">
        <TooltipTrigger className="w-8 h-8 bg-purple-600 rounded-full flex items-center justify-center hover:bg-purple-700 transition-colors cursor-pointer drop-shadow-md">
          <User01 className="w-4 h-4 text-white" />
        </TooltipTrigger>
      </Tooltip>
    </div>
  );
}
