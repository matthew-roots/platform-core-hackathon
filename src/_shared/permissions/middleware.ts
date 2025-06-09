import { APICallMeta } from "encore.dev";
import { APIError, middleware } from "encore.dev/api";
import log from "encore.dev/log";
import { hasPermissionTo } from "@/_shared/permissions/has-permission-to";
import { getAuthDataOrThrow } from "@/_shared/utils";
import { entityServiceMap } from "@/_shared/permissions/entity-service-map";

export const permissionMiddleware = middleware(
  { target: { auth: true } },
  async (req, next) => {
    const {
      api: { service, endpoint, tags },
    } = req.requestMeta as APICallMeta;
    log.info("Request", {
      service,
      endpoint,
      tags,
    });

    const key = `${endpoint}`;
    if (!entityServiceMap[key]) {
      log.warn("No entity found for service and endpoint", {
        service,
        endpoint,
        key,
      });
      throw APIError.notFound(
        `No entity found for service: ${service} and endpoint: ${endpoint}`,
      );
    }

    const [entity, action] = entityServiceMap[key];

    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, action, entity);

    // do something before the api handler
    const resp = await next(req);
    // do something after the api handler
    return resp;
  },
);
