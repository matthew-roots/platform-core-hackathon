import { APIError } from "encore.dev/api";
import { AuthData } from "@/services/identity/backend/models/models";
import { Action, Entity } from "@/types/base-models";

export function hasPermissionTo(
  subject: AuthData,
  action: Action,
  entity: Entity,
  throwError: boolean = true,
): boolean {
  // Fail fast
  if (!entity.actions.includes(action)) {
    throw new Error(`Invalid action: ${action} for entity: ${entity.scope}`);
  }

  const permission = `${entity.scope}:${action}`;
  if (subject.permissions.includes(permission)) {
    return true;
  }

  if (throwError) {
    throw APIError.permissionDenied(
      `Permission denied: ${subject.userType}:${subject.userID} does not have permission for ${entity.scope}:${action}`,
    );
  } else {
    return false;
  }
}
