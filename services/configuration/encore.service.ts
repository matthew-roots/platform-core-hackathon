import { Service } from "encore.dev/service";
import { permissionMiddleware } from "@/permission/permission.middleware";

export default new Service("configuration", {
  middlewares: [permissionMiddleware],
});
