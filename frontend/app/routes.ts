import { type RouteConfig } from "@react-router/dev/routes";
import { route, layout, index, prefix } from "@react-router/dev/routes";

export default [
  layout("routes/_layout.tsx", [
    index("routes/_index.tsx"),
    route("analytics", "routes/analytics/route.tsx"),
    route("canvas", "routes/canvas/route.tsx"),
    route("dashboard", "routes/dashboard/route.tsx"),
    route("projects", "routes/projects/route.tsx"),
    ...prefix("items", [
      index("routes/items/route.tsx"),
      route(":itemId", "routes/items/components/item/index.tsx"),
    ]),
    route("user-management", "routes/user-management/route.tsx"),
  ]),
  route("login", "routes/login/route.tsx"), // Login outside of main layout
] satisfies RouteConfig;
