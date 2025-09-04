import { type RouteConfig, index, route, layout } from "@react-router/dev/routes";

export default [
  route("login", "routes/login.tsx"),

  // The base layout wraps all main application routes.
  layout("app-shell/layouts/base-layout.tsx", [
    route("dashboard", "routes/dashboard.tsx"),
    route("projects", "routes/projects.tsx"),
  ]),
] satisfies RouteConfig;
