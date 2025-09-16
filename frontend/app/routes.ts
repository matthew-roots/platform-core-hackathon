import { type RouteConfig, route } from "@react-router/dev/routes";
import { flatRoutes } from "@react-router/fs-routes";

const getRoutes = async (): Promise<RouteConfig> => [
  route("/", "./routes/dashboard/route.tsx"),

  ...(await flatRoutes()),
];

export default getRoutes;
