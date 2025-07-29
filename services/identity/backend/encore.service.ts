import { Service } from "encore.dev/service";
import { permissionMiddleware } from "@/services/permissions/backend/middleware/permission.middleware";

export default new Service("identity", {
  middlewares: [permissionMiddleware],
});
