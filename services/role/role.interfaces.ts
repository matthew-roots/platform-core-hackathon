import {
  List,
  StandardServiceWithOrganizationId,
} from "@/types/service-interfaces";
import { organizationId } from "@roots-ai/platform-types/base-models";
import { ListRolesDto } from "./dto/list-roles.dto";

export interface RoleService<T> extends StandardServiceWithOrganizationId<T> {
  findMany(
    organizationId: organizationId,
    options: ListRolesDto,
  ): Promise<List<T>>;

  grant(
    organizationId: organizationId,
    userId: string,
    roleIds: string[],
  ): Promise<boolean>;
  revoke(
    organizationId: organizationId,
    userId: string,
    roleIds: string[],
  ): Promise<boolean>;
}
