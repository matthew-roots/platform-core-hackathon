import { type RouteConfig } from "@react-router/dev/routes";
import { route, layout, index } from "@react-router/dev/routes";

export default [
  layout("routes/_layout.tsx", [
    index("routes/_index.tsx"),
    route("analytics", "routes/analytics/route.tsx"),
    route("canvas", "routes/canvas/route.tsx"),
    route("dashboard", "routes/dashboard/route.tsx"),
    route("projects", "routes/projects/route.tsx"),
    route("items", "routes/items/route.tsx"),
    route("user-management", "routes/user-management/route.tsx"),
  ]),
  route("login", "routes/login/route.tsx"), // Login outside of main layout
] satisfies RouteConfig;
