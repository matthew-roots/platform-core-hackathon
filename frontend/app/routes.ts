import { type RouteConfig, route, index, layout } from "@react-router/dev/routes";

export default [
  layout("./routes/_layout.tsx", [
    index("./routes/_index.tsx"),
    route("canvas", "./routes/canvas/route.tsx"),
    route("items", "./routes/items._index.tsx"),
    route("analytics", "./routes/analytics._index.tsx"),
    route("user-management", "./routes/user-management._index.tsx"),
  ]),
] satisfies RouteConfig;
