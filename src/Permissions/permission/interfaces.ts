import { StandardService, List } from "@/_shared/service-interfaces";
import { ListPermissionsDto } from "@/Permissions/permission/dto/list-permissions.dto";

export interface PermissionService<T> extends StandardService<T> {
  findMany(options: ListPermissionsDto): Promise<List<T>>;

  assignToUser(
    tenantId: string,
    userId: string,
    permissionIds: string[],
  ): Promise<boolean>;

  removeFromUser(
    tenantId: string,
    userId: string,
    permissionIds: string[],
  ): Promise<boolean>;
}
