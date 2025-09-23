import type { organizationId } from "@roots-ai/platform-types/base-models";
import type { Permission } from "@roots-ai/platform-types/permission";

export function combinePermissions(
  permissions: Pick<Permission, "scope" | "action">[],
  roles: { permissions?: Pick<Permission, "scope" | "action">[] }[],
): Permission["key"][] {
  const combined = new Set<string>();

  permissions.map((p) => combined.add(toPermissionKey(p)));

  roles.map((r) => r.permissions?.map((p) => combined.add(toPermissionKey(p))));

  return Array.from(combined);
}

export function flattenPermissions(
  permissions: Record<string, any>[], //Permission[] | { permission: Permission }[],
  relationField?: "apiKeyPermissions" | "userPermissions",
  organizationId?: organizationId,
): Permission[] {
  return permissions.flatMap((data) => {
    data = data.permission || data; // Handle both cases where permission is nested

    const permission: Permission = {
      id: data.id,
      scope: data.scope,
      action: data.action,
      createdAt: data.createdAt,
      createdBy: data.createdBy,
      key: toPermissionKey(data),
    };

    if (organizationId) {
      permission.organizationId = organizationId;
    }

    if (relationField) {
      return data[relationField].map(
        (organization: { organizationId: string }) => ({
          ...permission,
          organizationId: organization.organizationId,
        }),
      );
    }

    return permission;
  });
}

export function toPermissionKey(
  permission: Partial<Permission>,
): Permission["key"] {
  return `${permission.scope}:${permission.action}`;
}
