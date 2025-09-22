import { StandardService, List } from "@/types/service-interfaces";
import { ListPermissionsDto } from "./dto/list-permissions.dto";

export interface PermissionService<T> extends StandardService<T> {
  findMany(options: ListPermissionsDto): Promise<List<T>>;

  assignToUser(
    organizationId: string,
    userId: string,
    permissionIds: string[],
  ): Promise<boolean>;

  removeFromUser(
    organizationId: string,
    userId: string,
    permissionIds: string[],
  ): Promise<boolean>;
}
