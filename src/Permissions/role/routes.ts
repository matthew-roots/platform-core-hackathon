import { api } from "encore.dev/api";
import type {
  SingleResponse,
  PaginatedListResponse,
  NoContentResponse,
} from "@/_shared/responses";
import { RoleController } from "@/Permissions/role/controller";
import type { RoleResponseDto } from "@/Permissions/role/dto/role-response.dto";
import type { ListRolesDto } from "@/Permissions/role/dto/list-roles.dto";
import type { CreateRoleDto } from "@/Permissions/role/dto/create-role.dto";
import type { UpdateRoleDto } from "@/Permissions/role/dto/update-role.dto";
import type { RoleByIdDto } from "@/Permissions/role/dto/role-by-id.dto";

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
