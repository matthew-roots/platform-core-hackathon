import type { Role } from "@roots-ai/platform-types/role";
import { flattenPermissions } from "@/permission/permission.utils";

export function flattenRolePermissions(
  roles: Record<string, any>[],
): Partial<Role>[] {
  return roles.map(({ role }) => ({
    id: role.id,
    name: role.name,
    organizationId: role.organizationId,
    permissions: flattenPermissions(role.permissions),
  }));
}
