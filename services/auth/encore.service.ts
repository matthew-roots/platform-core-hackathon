import { Service } from "encore.dev/service";
import { permissionMiddleware } from "@/permission/permission.middleware";

export default new Service("auth", {
  middlewares: [permissionMiddleware],
});
