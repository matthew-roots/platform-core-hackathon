import {
  List,
  StandardServiceWithTenantId,
} from "@/_shared/service-interfaces";
import { tenantId } from "@/_shared/base-models";
import { ListRolesDto } from "@/Permissions/role/dto/list-roles.dto";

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
