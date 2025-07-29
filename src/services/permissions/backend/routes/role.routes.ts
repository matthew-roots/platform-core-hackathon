import { api } from "encore.dev/api";
import type {
  SingleResponse,
  PaginatedListResponse,
  NoContentResponse,
} from "@/types/responses";
import { RoleController } from "@/services/permissions/backend/controllers/role.controller";
import type { RoleResponseDto } from "@/services/permissions/backend/dto/role-response.dto";
import type { ListRolesDto } from "@/services/permissions/backend/dto/list-roles.dto";
import type { CreateRoleDto } from "@/services/permissions/backend/dto/create-role.dto";
import type { UpdateRoleDto } from "@/services/permissions/backend/dto/update-role.dto";
import type { RoleByIdDto } from "@/services/permissions/backend/dto/role-by-id.dto";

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
  RoleController.listRoles,
);

export const createRole = api<CreateRoleDto, SingleResponse<RoleResponseDto>>(
  {
    auth: true,
    expose: true,
    method: "POST",
    path: "/role",
  },
  RoleController.createRole,
);

export const updateRole = api<UpdateRoleDto, SingleResponse<RoleResponseDto>>(
  {
    auth: true,
    expose: true,
    method: "PATCH",
    path: "/role/:id",
  },
  RoleController.updateRole,
);

export const deleteRole = api<RoleByIdDto, NoContentResponse>(
  {
    auth: true,
    expose: true,
    method: "DELETE",
    path: "/role/:id",
  },
  RoleController.deleteRole,
);
