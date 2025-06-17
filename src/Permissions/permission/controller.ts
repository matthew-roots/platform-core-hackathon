import { APIError } from "encore.dev/api";
import { permissionEntity } from "@/_shared/entities";
import { ApiPermission } from "@/_shared/permissions/decorator";
import { hasPermissionTo } from "@/_shared/permissions/has-permission-to";
import {
  singleResponse,
  paginatedResponse,
  getAuthDataOrThrow,
  checkTenantAccess,
  noContentResponse,
} from "@/_shared/utils";
import { SubjectType } from "@/Identity/models";
import { permissionService } from "@/Permissions/permission/service";
import type { PermissionResponseDto } from "@/Permissions/permission/dto/permission-response.dto";
import type { ListPermissionsDto } from "@/Permissions/permission/dto/list-permissions.dto";
import type { CreatePermissionDto } from "@/Permissions/permission/dto/create-permission.dto";
import type { PermissionByIdDto } from "@/Permissions/permission/dto/permission-by-id.dto";
import type { UserPermissionsDto } from "@/Permissions/permission/dto/user-permissions.dto";

export class PermissionController {
  static async listPermissions({
    scope,
    page = 1,
    apiKeyId,
    userId,
  }: ListPermissionsDto) {
    const authData = getAuthDataOrThrow();

    // Only require permission check if not accessing own resources
    const isAccessingOwnApiKey =
      authData.userType === SubjectType.ApiKey && authData.userID === apiKeyId;
    const isAccessingOwnUser =
      authData.userType === SubjectType.User && authData.userID === userId;

    if (!isAccessingOwnApiKey && !isAccessingOwnUser) {
      hasPermissionTo(authData, "list", permissionEntity);
    }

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
