import { Service } from "encore.dev/service";
import { permissionMiddleware } from "@/permissions/middleware/permission.middleware";

export default new Service("identity", {
  middlewares: [permissionMiddleware],
});
