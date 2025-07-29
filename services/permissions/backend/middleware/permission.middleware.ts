import { APICallMeta } from "encore.dev";
import { middleware } from "encore.dev/api";
import log from "encore.dev/log";
import { hasPermissionTo } from "@/libraries/permissions/has-permission-to";
import { getAuthDataOrThrow } from "@/libraries/utils/utils";
import { entityServiceMap } from "@/libraries/permissions/entity-service-map";

export const permissionMiddleware = middleware(
  { target: { auth: true } },
  async (req, next) => {
    const {
      api: { service, endpoint, tags },
    } = req.requestMeta as APICallMeta;
    log.info("[middleware:permission] Request", {
      service,
      endpoint,
      tags,
    });

    const key = `${endpoint}`;
    if (!entityServiceMap[key]) {
      log.warn(
        `[middleware:permission] No entity:action found for "${service}:${endpoint}"`,
      );
    } else {
      const [entity, action] = entityServiceMap[key];

      const authData = getAuthDataOrThrow();

      hasPermissionTo(authData, action, entity);
    }

    return next(req);
  },
);
