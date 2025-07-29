import type { Role } from "@/services/permissions/backend/models/role.models";
import { flattenPermissions } from "@/services/permissions/backend/utils/permission.utils";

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
