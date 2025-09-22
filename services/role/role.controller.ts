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
  checkOrganizationAccess,
} from "@/auth/utils/check-access";
import { roleService } from "@/role/role.service";
import type { RoleResponseDto } from "@/role/dto/role-response.dto";
import type { ListRolesDto } from "@/role/dto/list-roles.dto";
import type { CreateRoleDto } from "@/role/dto/create-role.dto";
import type { UpdateRoleDto } from "@/role/dto/update-role.dto";
import type { RoleByIdDto } from "@/role/dto/role-by-id.dto";
import type { UserRolesDto } from "@/role/dto/user-roles.dto";
import { hasPermissionTo } from "@roots-ai/platform-libraries/permissions/has-permission-to";

export class RoleController {
  static async listRoles({
    page = 1,
    apiKeyId,
    userId,
    organizationId,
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

    if (organizationId) {
      checkOrganizationAccess(organizationId);
    }

    const { data, total } = await roleService.findMany(
      authData.organizationId,
      {
        page,
        apiKeyId,
        userId,
      },
    );

    const response = { data, total, page };
    return paginatedResponse<RoleResponseDto>(response);
  }

  @ApiPermission(roleEntity, "create")
  static async createRole(data: CreateRoleDto) {
    checkOrganizationAccess(data.organizationId);

    if (data.permissionIds.length === 0) {
      throw APIError.invalidArgument("Role must have at least one permission");
    }

    const role = await roleService.create(data.organizationId, data);

    return singleResponse<RoleResponseDto>({ data: role });
  }

  @ApiPermission(roleEntity, "update")
  static async updateRole(data: UpdateRoleDto) {
    checkOrganizationAccess(data.organizationId);

    if (data.permissionIds.length === 0) {
      throw APIError.invalidArgument("Role must have at least one permission");
    }

    const role = await roleService.update(data.organizationId, data.id, data);

    return singleResponse<RoleResponseDto>({ data: role });
  }

  @ApiPermission(roleEntity, "delete")
  static async deleteRole({ id }: RoleByIdDto) {
    const authData = getAuthDataOrThrow();

    const data = await roleService.delete(authData.organizationId, id);
    if (!data) {
      throw APIError.notFound("Role not found");
    }

    return noContentResponse();
  }

  @ApiPermission(roleEntity, "grant")
  static async assignRolesToUser(data: UserRolesDto) {
    checkOrganizationAccess(data.organizationId);

    if (data.roleIds.length === 0) {
      throw APIError.invalidArgument("At least one role must be specified");
    }

    const assignments = await roleService.grant(
      data.organizationId,
      data.userId,
      data.roleIds,
    );

    return singleResponse({ data: assignments });
  }

  @ApiPermission(roleEntity, "revoke")
  static async removeRolesFromUser(data: UserRolesDto) {
    checkOrganizationAccess(data.organizationId);

    if (data.roleIds.length === 0) {
      throw APIError.invalidArgument("At least one role must be specified");
    }

    await roleService.revoke(data.organizationId, data.userId, data.roleIds);

    return singleResponse({ data: { success: true } });
  }
}
