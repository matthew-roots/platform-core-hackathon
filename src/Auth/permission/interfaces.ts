import { StandardService } from "@/_shared/service-interfaces";
import { ListPermissionsDto } from "./dto/list-permissions.dto";

export interface PermissionService<T> extends StandardService<T> {
  findMany(options: ListPermissionsDto): Promise<{ data: T[]; total: number }>;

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
