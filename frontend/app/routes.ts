import {
  type RouteConfig,
  route,
  layout,
  index,
} from "@react-router/dev/routes";

export default [
  layout("routes/_layout.tsx", [
    index("routes/_index.tsx"), // Keep separate index page
    route("canvas", "routes/canvas/route.tsx"),
    route("dashboard", "routes/dashboard/route.tsx"),
    route("analytics", "routes/analytics/route.tsx"),
    route("projects", "routes/projects/route.tsx"),
    route("user-management", "routes/user-management/route.tsx"),
    route("items", "routes/items/route.tsx"),
    route("login", "routes/login/route.tsx"),
  ]),
] satisfies RouteConfig;
