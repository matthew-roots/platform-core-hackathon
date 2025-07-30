import type { Role } from "@roots-ai/platform-types/role";
import { flattenPermissions } from "@/permissions/backend/utils/permission.utils";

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
