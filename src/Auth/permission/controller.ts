import { APIError } from "encore.dev/api";
import { permissionEntity } from "@/_shared/entities";
import { ApiPermission } from "@/_shared/permissions/decorator";
import {
  singleResponse,
  paginatedResponse,
  getAuthDataOrThrow,
  checkTenantAccess,
  noContentResponse,
} from "@/_shared/utils";
import { permissionService } from "@/Auth/permission/service";
import type { PermissionResponseDto } from "@/Auth/permission/dto/permission-response.dto";
import type { ListPermissionsDto } from "@/Auth/permission/dto/list-permissions.dto";
import type { CreatePermissionDto } from "@/Auth/permission/dto/create-permission.dto";
import type { PermissionByIdDto } from "@/Auth/permission/dto/permission-by-id.dto";
import type { UserPermissionsDto } from "@/Auth/permission/dto/user-permissions.dto";

export class PermissionController {
  @ApiPermission(permissionEntity, "list")
  static async listPermissions({
    scope,
    page = 1,
    apiKeyId,
    userId,
  }: ListPermissionsDto) {
    const { data, total } = await permissionService.findMany({
      scope,
      page,
      apiKeyId,
      userId,
    });

    const response = { data, total, page };
    return paginatedResponse<PermissionResponseDto>(response);
  }

  @ApiPermission(permissionEntity, "create")
  static async createPermission(permission: CreatePermissionDto) {
    try {
      const data = await permissionService.create(permission);
      return singleResponse<PermissionResponseDto>({ data });
    } catch (error: any) {
      if (error.code === "P2002") {
        throw APIError.alreadyExists(
          "Permission with this scope and action already exists",
        );
      }
      throw APIError.internal("Failed to create permission");
    }
  }

  @ApiPermission(permissionEntity, "delete")
  static async deletePermission({ id }: PermissionByIdDto) {
    const data = await permissionService.delete(id);
    if (!data) {
      throw APIError.notFound("Permission not found");
    }

    return noContentResponse();
  }

  @ApiPermission(permissionEntity, "grant")
  static async assignPermissionsToUser(data: UserPermissionsDto) {
    checkTenantAccess(data.tenantId);

    const assignments = await permissionService.assignToUser(
      data.tenantId,
      data.userId,
      data.permissionIds,
    );

    return singleResponse({ data: assignments });
  }

  @ApiPermission(permissionEntity, "revoke")
  static async removePermissionsFromUser(data: UserPermissionsDto) {
    checkTenantAccess(data.tenantId);

    await permissionService.removeFromUser(
      data.tenantId,
      data.userId,
      data.permissionIds,
    );

    return singleResponse({ data: { success: true } });
  }
}
