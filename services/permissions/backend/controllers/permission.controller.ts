import { APIError } from "encore.dev/api";
import { permissionEntity } from "@roots-ai/platform-libraries/permissions/entities";
import { ApiPermission } from "@roots-ai/platform-libraries/permissions/decorator";
import { hasPermissionTo } from "@roots-ai/platform-libraries/permissions/has-permission-to";
import {
  singleResponse,
  paginatedResponse,
  noContentResponse,
} from "@roots-ai/platform-libraries/utils/utils";
import { SubjectType } from "@roots-ai/platform-types/subject";
import {
  getAuthDataOrThrow,
  checkTenantAccess,
} from "@/auth/backend/utils/check-access";
import { permissionService } from "@/permissions/backend/services/permission.service";
import type { PermissionResponseDto } from "@/permissions/backend/dto/permission-response.dto";
import type { ListPermissionsDto } from "@/permissions/backend/dto/list-permissions.dto";
import type { CreatePermissionDto } from "@/permissions/backend/dto/create-permission.dto";
import type { PermissionByIdDto } from "@/permissions/backend/dto/permission-by-id.dto";
import type { UserPermissionsDto } from "@/permissions/backend/dto/user-permissions.dto";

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
