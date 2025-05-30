import { api, APIError } from "encore.dev/api";
import { permissionEntity } from "@/_shared/entities";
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
import { PermissionService } from "@/Auth/permission/service";
import type { PermissionResponseDto } from "@/Auth/permission/dto/permission-response.dto";
import type { ListPermissionsDto } from "@/Auth/permission/dto/list-permissions.dto";
import type { CreatePermissionDto } from "@/Auth/permission/dto/create-permission.dto";
import type { PermissionByIdDto } from "@/Auth/permission/dto/permission-by-id.dto";

export const listPermissions = api<
  ListPermissionsDto,
  PaginatedListResponse<PermissionResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/permission",
    tags: ["paginated"],
  },
  async ({ scope, page = 1 }) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "list", permissionEntity);

    const { data, total } = await PermissionService.findMany({
      scope,
      page,
    });

    const response = { data, total, page };
    return paginatedResponse<PermissionResponseDto>(response);
  },
);

export const createPermission = api<
  CreatePermissionDto,
  SingleResponse<PermissionResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "PUT",
    path: "/permission",
  },
  async (permission) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "create", permissionEntity);

    try {
      const data = await PermissionService.create(permission);
      return singleResponse<PermissionResponseDto>({ data });
    } catch (error: any) {
      if (error.code === "P2002") {
        throw APIError.alreadyExists(
          "Permission with this scope and action already exists",
        );
      }
      throw APIError.internal("Failed to create permission");
    }
  },
);

export const deletePermission = api<
  PermissionByIdDto,
  SingleResponse<PermissionResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "DELETE",
    path: "/permission/:id",
  },
  async ({ id }) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "delete", permissionEntity);

    const data = await PermissionService.delete(id);
    if (!data) {
      throw APIError.notFound("Permission not found");
    }

    return singleResponse<PermissionResponseDto>({ data });
  },
);
