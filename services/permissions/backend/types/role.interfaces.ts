import {
  List,
  StandardServiceWithTenantId,
} from "@roots-ai/platform-types/service-interfaces";
import { tenantId } from "@roots-ai/platform-types/base-models";
import { ListRolesDto } from "@/permissions/backend/dto/list-roles.dto";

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
