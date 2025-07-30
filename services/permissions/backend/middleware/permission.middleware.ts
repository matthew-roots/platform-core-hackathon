import { APICallMeta } from "encore.dev";
import { middleware } from "encore.dev/api";
import log from "encore.dev/log";
import { hasPermissionTo } from "@roots-ai/platform-libraries/permissions/has-permission-to";
import { entityServiceMap } from "@roots-ai/platform-libraries/permissions/entity-service-map";
import { getAuthDataOrThrow } from "@/auth/backend/utils/check-access";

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
