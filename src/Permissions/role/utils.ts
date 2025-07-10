import type { Role } from "@/Permissions/models";
import { flattenPermissions } from "@/Permissions/permission/utils";

export function flattenRolePermissions(
  roles: Record<string, any>[],
): Partial<Role>[] {
  return roles.map(({ role }) => ({
    id: role.id,
    name: role.name,
    tenantId: role.tenantId,
    permissions: flattenPermissions(role.permissions),
  }));
}
