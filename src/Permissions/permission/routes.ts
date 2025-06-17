import { api } from "encore.dev/api";
import type {
  SingleResponse,
  PaginatedListResponse,
  NoContentResponse,
} from "@/_shared/responses";
import { PermissionController } from "@/Permissions/permission/controller";
import type { PermissionResponseDto } from "@/Permissions/permission/dto/permission-response.dto";
import type { ListPermissionsDto } from "@/Permissions/permission/dto/list-permissions.dto";
import type { CreatePermissionDto } from "@/Permissions/permission/dto/create-permission.dto";
import type { PermissionByIdDto } from "@/Permissions/permission/dto/permission-by-id.dto";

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
  PermissionController.listPermissions,
);

export const createPermission = api<
  CreatePermissionDto,
  SingleResponse<PermissionResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "POST",
    path: "/permission",
  },
  PermissionController.createPermission,
);

export const deletePermission = api<PermissionByIdDto, NoContentResponse>(
  {
    auth: true,
    expose: true,
    method: "DELETE",
    path: "/permission/:id",
  },
  PermissionController.deletePermission,
);
