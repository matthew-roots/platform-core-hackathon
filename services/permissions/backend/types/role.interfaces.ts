import { List, StandardServiceWithTenantId } from "@/types/service-interfaces";
import { tenantId } from "@/types/base-models";
import { ListRolesDto } from "@/services/permissions/backend/dto/list-roles.dto";

export interface RoleService<T> extends StandardServiceWithTenantId<T> {
  findMany(tenantId: tenantId, options: ListRolesDto): Promise<List<T>>;

  grant(
    tenantId: tenantId,
    userId: string,
    roleIds: string[],
  ): Promise<boolean>;
  revoke(
    tenantId: tenantId,
    userId: string,
    roleIds: string[],
  ): Promise<boolean>;
}
