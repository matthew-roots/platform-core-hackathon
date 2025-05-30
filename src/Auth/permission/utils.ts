import { Permission } from "../models";

export function flattenPermissions(
  permissions: Record<string, any>[],
): Permission[] {
  return permissions.map(({ permission }) => permission);
}

export function toPermissionKey(permission: Permission): Permission["key"] {
  return `${permission.scope}:${permission.action}`;
}
