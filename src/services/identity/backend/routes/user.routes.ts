import { api } from "encore.dev/api";
import type {
  SingleResponse,
  PaginatedListResponse,
  NoContentResponse,
} from "@/types/responses";
import { UserController } from "@/services/identity/backend/controllers/user.controller";
import type { UserResponseDto } from "@/services/identity/backend/dto/user-response.dto";
import type { ListUsersDto } from "@/services/identity/backend/dto/list-users.dto";
import type { CreateUserDto } from "@/services/identity/backend/dto/create-user.dto";
import type { UpdateUserDto } from "@/services/identity/backend/dto/update-user.dto";
import type { UserByIdDto } from "@/services/identity/backend/dto/user-by-id.dto";

export const listUsers = api<
  ListUsersDto,
  PaginatedListResponse<UserResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/user",
    tags: ["paginated"],
  },
  UserController.listUsers,
);

export const createUser = api<CreateUserDto, SingleResponse<UserResponseDto>>(
  {
    auth: true,
    expose: true,
    method: "POST",
    path: "/user",
  },
  UserController.createUser,
);

export const getUserById = api<UserByIdDto, SingleResponse<UserResponseDto>>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/user/:id",
  },
  UserController.getUserById,
);

export const updateUser = api<UpdateUserDto, SingleResponse<UserResponseDto>>(
  {
    auth: true,
    expose: true,
    method: "PATCH",
    path: "/user/:id",
  },
  UserController.updateUser,
);

export const deleteUser = api<UserByIdDto, NoContentResponse>(
  {
    auth: true,
    expose: true,
    method: "DELETE",
    path: "/user/:id",
  },
  UserController.deleteUser,
);
