import { api } from "encore.dev/api";
import type {
  SingleResponse,
  PaginatedListResponse,
  NoContentResponse,
} from "@roots-ai/platform-types/responses";
import { PermissionController } from "@/permissions/backend/controllers/permission.controller";
import type { PermissionResponseDto } from "@/permissions/backend/dto/permission-response.dto";
import type { ListPermissionsDto } from "@/permissions/backend/dto/list-permissions.dto";
import type { CreatePermissionDto } from "@/permissions/backend/dto/create-permission.dto";
import type { PermissionByIdDto } from "@/permissions/backend/dto/permission-by-id.dto";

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
