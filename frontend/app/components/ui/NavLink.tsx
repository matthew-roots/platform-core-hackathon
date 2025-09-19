import { Link, useLocation } from "react-router";

interface NavLinkProps {
  to: string;
  children: React.ReactNode;
  className?: string;
}

export default function NavLink({
  to,
  children,
  className = "",
}: NavLinkProps) {
  const location = useLocation();

  // Helper function to check if current route is active
  const isActiveRoute = (path: string) => {
    return (
      location.pathname === path || location.pathname.startsWith(path + "/")
    );
  };

  return (
    <Link
      to={to}
      className={`text-sm font-medium transition-colors hover:text-gray-900 ${
        isActiveRoute(to)
          ? "text-gray-900 border-b-2 border-purple-600 pb-1"
          : "text-gray-600"
      } ${className}`}
    >
      {children}
    </Link>
  );
}
