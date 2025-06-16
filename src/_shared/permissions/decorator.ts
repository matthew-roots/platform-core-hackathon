import log from "encore.dev/log";
import { Entity } from "@/_shared/base-models";
import { entityServiceMap } from "@/_shared/permissions/entity-service-map";

export function ApiPermission<T extends Entity>(
  entity: T,
  // action must be a string from the entity's actions array
  action: T["actions"][number],
): MethodDecorator {
  if (!entity.actions.includes(action)) {
    throw new Error(`Invalid action: ${action} for entity: ${entity.scope}`);
  }

  return (
    target: any,
    propertyKey: string | symbol,
    descriptor: PropertyDescriptor,
  ) => {
    if (entityServiceMap[propertyKey]) {
      throw new Error(
        `Permission already applied for ${String(propertyKey)}: ${
          entityServiceMap[propertyKey]
        }`,
      );
    }

    entityServiceMap[propertyKey] = [entity, action];
    log.info(
      `Applying permission: ${entity.scope}:${action} to ${String(
        propertyKey,
      )}`,
    );
    return descriptor;
  };
}
