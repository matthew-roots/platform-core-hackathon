import { Service } from "encore.dev/service";
import { permissionMiddleware } from "@/permissions/backend/middleware/permission.middleware";

export default new Service("permissions", {
  middlewares: [permissionMiddleware],
});
