import { APIError } from "encore.dev/api";
import { roleEntity } from "@roots-ai/platform-libraries/permissions/entities";
import { ApiPermission } from "@roots-ai/platform-libraries/permissions/decorator";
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
import { roleService } from "@/permissions/backend/services/role.service";
import type { RoleResponseDto } from "@/permissions/backend/dto/role-response.dto";
import type { ListRolesDto } from "@/permissions/backend/dto/list-roles.dto";
import type { CreateRoleDto } from "@/permissions/backend/dto/create-role.dto";
import type { UpdateRoleDto } from "@/permissions/backend/dto/update-role.dto";
import type { RoleByIdDto } from "@/permissions/backend/dto/role-by-id.dto";
import type { UserRolesDto } from "@/permissions/backend/dto/user-roles.dto";
import { hasPermissionTo } from "@roots-ai/platform-libraries/permissions/has-permission-to";

export class RoleController {
  static async listRoles({
    page = 1,
    apiKeyId,
    userId,
    tenantId,
  }: ListRolesDto) {
    const authData = getAuthDataOrThrow();

    // Only require permission check if not accessing own resources
    const isAccessingOwnApiKey =
      authData.userType === SubjectType.ApiKey && authData.userID === apiKeyId;
    const isAccessingOwnUser =
      authData.userType === SubjectType.User && authData.userID === userId;

    if (!isAccessingOwnApiKey && !isAccessingOwnUser) {
      hasPermissionTo(authData, "list", roleEntity);
    }

    if (tenantId) {
      checkTenantAccess(tenantId);
    }

    const { data, total } = await roleService.findMany(authData.tenantId, {
      page,
      apiKeyId,
      userId,
    });

    const response = { data, total, page };
    return paginatedResponse<RoleResponseDto>(response);
  }

  @ApiPermission(roleEntity, "create")
  static async createRole(data: CreateRoleDto) {
    checkTenantAccess(data.tenantId);

    if (data.permissionIds.length === 0) {
      throw APIError.invalidArgument("Role must have at least one permission");
    }

    const role = await roleService.create(data.tenantId, data);

    return singleResponse<RoleResponseDto>({ data: role });
  }

  @ApiPermission(roleEntity, "update")
  static async updateRole(data: UpdateRoleDto) {
    checkTenantAccess(data.tenantId);

    if (data.permissionIds.length === 0) {
      throw APIError.invalidArgument("Role must have at least one permission");
    }

    const role = await roleService.update(data.tenantId, data.id, data);

    return singleResponse<RoleResponseDto>({ data: role });
  }

  @ApiPermission(roleEntity, "delete")
  static async deleteRole({ id }: RoleByIdDto) {
    const authData = getAuthDataOrThrow();

    const data = await roleService.delete(authData.tenantId, id);
    if (!data) {
      throw APIError.notFound("Role not found");
    }

    return noContentResponse();
  }

  @ApiPermission(roleEntity, "grant")
  static async assignRolesToUser(data: UserRolesDto) {
    checkTenantAccess(data.tenantId);

    if (data.roleIds.length === 0) {
      throw APIError.invalidArgument("At least one role must be specified");
    }

    const assignments = await roleService.grant(
      data.tenantId,
      data.userId,
      data.roleIds,
    );

    return singleResponse({ data: assignments });
  }

  @ApiPermission(roleEntity, "revoke")
  static async removeRolesFromUser(data: UserRolesDto) {
    checkTenantAccess(data.tenantId);

    if (data.roleIds.length === 0) {
      throw APIError.invalidArgument("At least one role must be specified");
    }

    await roleService.revoke(data.tenantId, data.userId, data.roleIds);

    return singleResponse({ data: { success: true } });
  }
}
