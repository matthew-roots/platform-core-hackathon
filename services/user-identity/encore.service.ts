import { Service } from "encore.dev/service";
import { permissionMiddleware } from "@/permission/permission.middleware";

export default new Service("user-identity", {
  middlewares: [permissionMiddleware],
});
