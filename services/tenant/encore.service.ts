import { Service } from "encore.dev/service";
import { permissionMiddleware } from "@/permissions/middleware/permission.middleware";

export default new Service("tenant", {
  middlewares: [permissionMiddleware],
});
