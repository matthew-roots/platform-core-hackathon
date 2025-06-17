import { Service } from "encore.dev/service";
import { permissionMiddleware } from "@/_shared/permissions/middleware";

export default new Service("Tenant", {
  middlewares: [permissionMiddleware],
});
