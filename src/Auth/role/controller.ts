import { api, APIError } from "encore.dev/api";
import { roleEntity } from "@/_shared/entities";
import { hasPermissionTo } from "@/_shared/has-permission-to";
import {
  getAuthDataOrThrow,
  singleResponse,
  paginatedResponse,
} from "@/_shared/utils";
import type {
  SingleResponse,
  PaginatedListResponse,
} from "@/_shared/responses";
import { RoleService } from "@/Auth/role/service";
import type { RoleResponseDto } from "@/Auth/role/dto/role-response.dto";
import type { ListRolesDto } from "@/Auth/role/dto/list-roles.dto";
import type { CreateRoleDto } from "@/Auth/role/dto/create-role.dto";
import type { UpdateRoleDto } from "@/Auth/role/dto/update-role.dto";
import type { RoleByIdDto } from "@/Auth/role/dto/role-by-id.dto";

export const listRoles = api<
  ListRolesDto,
  PaginatedListResponse<RoleResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/role",
    tags: ["paginated"],
  },
  async ({ page = 1 }) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "list", roleEntity);

    const { data, total } = await RoleService.findMany(authData.tenantId, {
      page,
    });

    const response = { data, total, page };
    return paginatedResponse<RoleResponseDto>(response);
  },
);

export const createRole = api<CreateRoleDto, SingleResponse<RoleResponseDto>>(
  {
    auth: true,
    expose: true,
    method: "PUT",
    path: "/role",
  },
  async (role) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "create", roleEntity);

    if (role.tenantId !== authData.tenantId) {
      throw APIError.permissionDenied(
        "You are not allowed to access this tenant",
      );
    }

    const data = await RoleService.create(authData.tenantId, role);

    return singleResponse<RoleResponseDto>({ data });
  },
);

export const updateRole = api<UpdateRoleDto, SingleResponse<RoleResponseDto>>(
  {
    auth: true,
    expose: true,
    method: "PATCH",
    path: "/role/:id",
  },
  async (role) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "update", roleEntity);

    // If tenantId is provided in body, validate it matches auth
    if (role.tenantId && role.tenantId !== authData.tenantId) {
      throw APIError.permissionDenied(
        "You are not allowed to access this tenant",
      );
    }

    const data = await RoleService.update(authData.tenantId, role.id, role);
    if (!data) {
      throw APIError.notFound("Role not found");
    }

    return singleResponse<RoleResponseDto>({ data });
  },
);

export const deleteRole = api<RoleByIdDto, SingleResponse<RoleResponseDto>>(
  {
    auth: true,
    expose: true,
    method: "DELETE",
    path: "/role/:id",
  },
  async ({ id }) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "delete", roleEntity);

    const data = await RoleService.delete(authData.tenantId, id);
    if (!data) {
      throw APIError.notFound("Role not found");
    }

    return singleResponse<RoleResponseDto>({ data });
  },
);
